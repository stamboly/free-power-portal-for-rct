import sys
import socket
import time

sys.path.insert(0, 'vendor')
import rctclient.frame as rf
import rctclient.utils as ru
import rctclient.registry as rr
from rctclient.types import Command

RCT_IP = '192.168.188.81'
RCT_PORT = 8899

# Nur eine OID um Timeouts zu minimieren
OID = 0x4e49aec5 

def run():
    reg = rr.REGISTRY
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(5)
    s.connect((RCT_IP, RCT_PORT))
    
    try:
        for _ in range(5):
            frame = rf.SendFrame(Command.READ, OID)
            s.sendall(frame.data)
            buf = s.recv(2048)
            res = rf.ReceiveFrame()
            res.consume(buf)
            if res.complete():
                obj = reg.get_by_id(res.id)
                val = ru.decode_value(obj.response_data_type, res.data)
                print(f"{obj.name}: {val}")
            time.sleep(1)
    finally:
        s.close()

if __name__ == '__main__':
    run()
