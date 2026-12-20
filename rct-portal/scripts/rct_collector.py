"""
RCT Power Collector - Server-Version
Lauscht auf Port 8899 und wartet darauf, dass der Inverter eine TCP-Verbindung
aufbaut und seine Daten streamt (RCT Serial Communication Protocol).
Der Collector ist der Server, der Inverter ist der Client.
"""
import os
import socket
import socketserver
import threading
import time
import requests
import sys

# vendor-Ordner robust finden (Container: /app/vendor, lokal: ../vendor)
_here = os.path.dirname(os.path.abspath(__file__))
for _candidate in (
    os.path.join(_here, "vendor"),
    os.path.join(_here, "..", "vendor"),
    "vendor",
):
    if os.path.isdir(_candidate):
        sys.path.insert(0, os.path.abspath(_candidate))
        break

import rctclient.frame as rf
import rctclient.utils as ru
import rctclient.registry as rr
from rctclient.types import Command
from rctclient.exceptions import ReceiveFrameError

# Konfiguration ueber Umgebungsvariablen (gesetzt in docker-compose.yml)
INFLUX_URL = os.environ.get("INFLUX_URL", "http://localhost:8086")
TOKEN = os.environ.get("INFLUX_TOKEN", os.environ.get("TOKEN", "my-super-secret-token"))
ORG = os.environ.get("INFLUX_ORG", os.environ.get("ORG", "rct_org"))
BUCKET = os.environ.get("INFLUX_BUCKET", os.environ.get("BUCKET", "rct_data"))
HOST = os.environ.get("COLLECTOR_HOST", os.environ.get("HOST", "0.0.0.0"))  # Lauschen auf allen Interfaces
PORT = int(os.environ.get("COLLECTOR_PORT", os.environ.get("PORT", "8899")))  # Inverter verbindet sich hierher

# Wichtige OIDs für READ-Anfragen (um den Datenstrom zu starten)
CURATED_OIDS = [
    0x4e49aec5,  # g_sync.p_ac_sum
    0x400f015b,  # g_sync.p_acc_lp
    0x1ac87aa0,  # g_sync.p_ac_load_sum_lp
    0x91617c58,  # g_sync.p_ac_grid_sum_lp
    0xaa9aa253,  # dc_conv.dc_conv_struct[1].p_dc
    0xb5317b78,  # dc_conv.dc_conv_struct[0].p_dc
    0xcb5d21b,   # dc_conv.dc_conv_struct[1].p_dc_lp
    0xdb11855b,  # dc_conv.dc_conv_struct[0].p_dc_lp
    0x959930bf,  # battery.soc
    0xfae429c5,  # rb485.f_grid[1]
    # Tageswerte
    0x3c87c4f5,  # energy.e_grid_feed_day
    0x867def7d,  # energy.e_grid_load_day
    0x2ae703f2,  # energy.e_dc_day[0]
    0xfbf3ce97,  # energy.e_dc_day[1]
    # Monatswerte
    0x65b624ab,  # energy.e_grid_feed_month
    0x126abc86,  # energy.e_grid_load_month
    0x81ae960b,  # energy.e_dc_month[0]
    0x7ab9b045,  # energy.e_dc_month[1]
    # Jahreswerte
    0x26effc2f,  # energy.e_grid_feed_year
    0xde17f021,  # energy.e_grid_load_year
    0xaf64d0fe,  # energy.e_dc_year[0]
    0xbd55d796,  # energy.e_dc_year[1]
    # Gesamtwerte
    0x44d4c533,  # energy.e_grid_feed_total
    0x62fbe7dc,  # energy.e_grid_load_total
    0xfc724a9e,  # energy.e_dc_total[0]
    0x68eefd3d,  # energy.e_dc_total[1]
    # Zusatzwerte Netz
    0x21ee7cbb,  # rb485.u_l_grid[2]
    0x8e41fc47,  # iso_struct.Rp
]


def write_to_influx(field, value):
    url = f"{INFLUX_URL}/api/v2/write?org={ORG}&bucket={BUCKET}&precision=s"
    headers = {"Authorization": f"Token {TOKEN}", "Content-Type": "text/plain; charset=utf-8"}
    safe_field = field.replace(" ", "\\ ").replace(",", "\\,").replace("=", "\\=")
    line = f"rct_metrics {safe_field}={float(value)}"
    try:
        r = requests.post(url, headers=headers, data=line, timeout=2)
        if r.status_code not in (204, 200):
            print(f"Influx Error {r.status_code}: {r.text[:300]}", flush=True)
            return False
        return True
    except Exception as e:
        print(f"Influx Network Error: {e}", flush=True)
        return False


class StreamParser:
    """Persistent RCT-Frame-Parser fuer TCP-Stream (serverseitig)."""

    def __init__(self):
        self.buffer = bytearray()
        self.parser = rf.ReceiveFrame()
        self.frames_seen = 0
        self.frames_ignored = 0
        self.errors = 0

    def feed(self, data: bytes):
        self.buffer += data

    def next_frame(self):
        """Gibt (parser) zurueck, wenn ein Frame komplett ist, sonst None."""
        if not self.buffer:
            return None
        try:
            consumed = self.parser.consume(bytes(self.buffer))
        except ReceiveFrameError as e:
            self.errors += 1
            skip = max(1, int(getattr(e, "consumed_bytes", 1) or 1))
            del self.buffer[:skip]
            self.parser = rf.ReceiveFrame()
            return "__resync__"
        except Exception as e:
            self.errors += 1
            print(f"Parser-Fehler: {e}", flush=True)
            self.parser = rf.ReceiveFrame()
            self.buffer = bytearray()
            return "__resync__"

        if consumed and consumed > 0:
            del self.buffer[:consumed]

        if self.parser.complete():
            frame = self.parser
            self.frames_seen += 1
            self.parser = rf.ReceiveFrame()
            return ("frame", frame)
        return None


class StreamHandler(socketserver.StreamRequestHandler):
    """Behandelt eine eingehende TCP-Verbindung vom Inverter."""

    def handle(self):
        client_ip = self.client_address[0]
        print(f"Inverter verbunden von {client_ip}", flush=True)

        sp = StreamParser()
        reg = rr.REGISTRY

        # Sende READ-Anfragen fuer wichtige OIDs, um den Datenstrom zu starten
        for oid in CURATED_OIDS:
            try:
                self.request.sendall(rf.SendFrame(Command.READ, oid).data)
                time.sleep(0.1)
            except Exception as e:
                print(f"READ-Send-Fehler OID {hex(oid)}: {e}", flush=True)
                break

        # Warte auf Antworten und streame eingehende Daten.
        # recv-Timeout, damit die periodischen READ-Anfragen auch dann
        # gesendet werden, wenn der Inverter gerade keine Daten schickt.
        # Sonst blockiert recv() fuer immer und der Datenstrom schlaeft ein.
        self.request.settimeout(1.0)
        last_heartbeat = time.time()
        while True:
            try:
                try:
                    chunk = self.request.recv(4096)
                except socket.timeout:
                    chunk = None

                if chunk == b"":
                    print(f"Inverter {client_ip} hat Verbindung geschlossen", flush=True)
                    break

                if chunk:
                    sp.feed(chunk)

                    # Alle verfuegbaren Frames aus dem Buffer verarbeiten
                    while True:
                        res = sp.next_frame()
                        if res is None:
                            break
                        if res == "__resync__":
                            continue

                        kind, frame = res

                        if frame.command == Command.RESPONSE:
                            try:
                                obj = reg.get_by_id(frame.id)
                                val = ru.decode_value(obj.response_data_type, frame.data)
                                if obj is not None and isinstance(val, (int, float)):
                                    if isinstance(val, bool):
                                        continue
                                    write_to_influx(obj.name, val)
                                    print(f"[{time.strftime('%H:%M:%S')}] {obj.name}: {val}", flush=True)
                            except KeyError:
                                sp.frames_ignored += 1
                            except Exception as e:
                                print(f"Decode-Fehler OID {hex(frame.id)}: {e}", flush=True)
                                sp.frames_ignored += 1
                        else:
                            sp.frames_ignored += 1

                # Periodisch READ-Anfragen wiederholen (alle 5 Sekunden)
                now = time.time()
                if now - last_heartbeat >= 5:
                    for oid in CURATED_OIDS:
                        try:
                            self.request.sendall(rf.SendFrame(Command.READ, oid).data)
                            time.sleep(0.05)
                        except Exception:
                            break
                    last_heartbeat = now
                    print(f"  [parser] frames={sp.frames_seen} ignored={sp.frames_ignored} errors={sp.errors} buffer={len(sp.buffer)}", flush=True)

            except (ConnectionResetError, BrokenPipeError, OSError):
                print(f"Verbindung zu {client_ip} unterbrochen", flush=True)
                break
            except Exception as e:
                print(f"Handler-Fehler: {e}", flush=True)
                break

        print(f"Inverter {client_ip} getrennt", flush=True)


class ThreadedTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def run():
    reg = rr.REGISTRY
    print(f"Collector-Server gestartet. Lauscht auf {HOST}:{PORT}", flush=True)
    print(f"InfluxDB: {INFLUX_URL}, Bucket: {BUCKET}, Org: {ORG}", flush=True)
    print(f"Warte auf Inverter-Verbindung...", flush=True)

    server = ThreadedTCPServer((HOST, PORT), StreamHandler)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Collector gestoppt.", flush=True)
        server.shutdown()


if __name__ == '__main__':
    run()