import socket
import sys
import threading

# Pfad zur eingebundenen rctclient-Bibliothek
sys.path.insert(0, 'vendor')
import rctclient.frame as rf
import rctclient.utils as ru
import rctclient.registry as rr

def handle_client(conn, addr):
    print(f"[{addr}] Verbindung etabliert.")
    reg = rr.REGISTRY
    
    try:
        # Wir halten ein persistentes Frame-Objekt, um Fragmente über mehrere recv()-Aufrufe korrekt zusammenzusetzen
        receive_frame = rf.ReceiveFrame()
        
        while True:
            data = conn.recv(1024)
            if not data:
                print(f"[{addr}] Verbindung geschlossen.")
                break
            
            # Die consume-Methode gibt zurück, wie viele Bytes verarbeitet wurden
            # und signalisiert über complete(), wenn der Frame fertig ist.
            try:
                receive_frame.consume(data)
                
                if receive_frame.complete():
                    oid = receive_frame.id
                    try:
                        obj = reg.get_by_id(oid)
                        val = ru.decode_value(obj.response_data_type, receive_frame.data)
                        unit = getattr(obj, 'unit', '') or ''
                        print(f"[{addr}] OID: {hex(oid)} | {obj.name:<30} : {val} {unit}")
                    except KeyError:
                        print(f"[{addr}] OID: {hex(oid)} | UNKNOWN | Data: {receive_frame.data.hex()}")
                    
                    # Frame-Objekt für den nächsten Frame zurücksetzen
                    receive_frame = rf.ReceiveFrame()
            
            except Exception as e:
                print(f"[{addr}] Fehler beim Parsen: {e}")
                # Bei einem Fehler setzen wir den Parser neu auf, um uns wieder zu synchronisieren
                receive_frame = rf.ReceiveFrame()
                
    except Exception as e:
        print(f"[{addr}] Verbindungsfehler: {e}")
    finally:
        conn.close()

def start_server(host='0.0.0.0', port=8899):
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server.bind((host, port))
    server.listen(5)
    
    print(f"RCT-Server lauscht auf {host}:{port}...")
    print("Warte auf Daten vom Wechselrichter...")

    while True:
        conn, addr = server.accept()
        thread = threading.Thread(target=handle_client, args=(conn, addr))
        thread.start()

if __name__ == '__main__':
    start_server()
