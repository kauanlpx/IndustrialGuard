"""Gateway somente leitura: MQTT e OPC UA -> banco."""
import asyncio,json,math,os,time
from datetime import datetime,timezone
import paho.mqtt.client as mqtt
from asyncua import Client
from prometheus_client import Counter,Gauge,start_http_server
from .database import SessionLocal
from .ingest import record
from . import models as m

MSG=Counter("ig_gateway_readings_total","Leituras",["protocol","result"])
UP=Gauge("ig_gateway_connected","Conexao ativa",["protocol"])
LAST=Gauge("ig_gateway_last_reading_timestamp","Ultima leitura aceita",["protocol"])

def save(protocol,sensor_id,value,when=None):
    try:
        value=float(value)
        when=datetime.fromisoformat(when.replace("Z","+00:00")) if isinstance(when,str) else (when or datetime.now(timezone.utc))
        if when.tzinfo is None: when=when.replace(tzinfo=timezone.utc)
        with SessionLocal() as db:
            s=db.get(m.Sensor,sensor_id)
            if not math.isfinite(value) or not s or not s.is_active:
                MSG.labels(protocol,"rejected").inc(); return
            record(db,s,value,when,{"source":protocol})
        MSG.labels(protocol,"accepted").inc(); LAST.labels(protocol).set(time.time())
    except Exception as e:
        MSG.labels(protocol,"error").inc(); print(protocol,"erro:",e,flush=True)

def on_message(client,userdata,msg):
    try:
        data=json.loads(msg.payload); save("mqtt",msg.topic.split("/")[1],data["value"],data.get("measured_at"))
    except Exception as e:
        MSG.labels("mqtt","error").inc(); print("mqtt payload inválido:",e,flush=True)

def start_mqtt():
    c=mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    def connected(client,u,flags,reason,props):
        if not reason.is_failure: client.subscribe("ig/+/telemetry",qos=1); UP.labels("mqtt").set(1)
    c.on_connect=connected; c.on_message=on_message
    c.on_disconnect=lambda *a: UP.labels("mqtt").set(0)
    c.connect_async(os.getenv("MQTT_HOST","mosquitto"),1883); c.loop_start()

class Handler:
    def __init__(self,mapping): self.mapping=mapping
    def datachange_notification(self,node,val,data):
        dv=data.monitored_item.Value
        if not dv.StatusCode.is_good(): MSG.labels("opcua","rejected").inc(); return
        asyncio.get_running_loop().run_in_executor(None,save,"opcua",self.mapping[node.nodeid.to_string()],val,dv.SourceTimestamp)

async def opcua():
    while True:
        try:
            with open("opcua.json") as f: mapping=json.load(f)
            if not mapping: await asyncio.sleep(10); continue
            async with Client(os.getenv("OPCUA_URL","opc.tcp://opcua-sim:4840/ig/")) as c:
                sub=await c.create_subscription(1000,Handler(mapping))
                await sub.subscribe_data_change([c.get_node(n) for n in mapping])
                UP.labels("opcua").set(1)
                while True:
                    await asyncio.sleep(5); await c.check_connection()
        except Exception as e:
            UP.labels("opcua").set(0); print("opcua:",e,flush=True); await asyncio.sleep(5)

if __name__=="__main__":
    start_http_server(9100); start_mqtt(); asyncio.run(opcua())
