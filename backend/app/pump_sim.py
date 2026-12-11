"""Bomba hidráulica simulada: publica por MQTT e aceita falhas em ig/sim/command."""
import json, math, os, random, time
import paho.mqtt.client as mqtt
from sqlalchemy import select
from .database import SessionLocal
from . import models as m

FAULTS = ["normal", "cavitacao", "filtro", "vazamento", "rolamento"]
# chave: (código, unidade, mínimo, máximo)
SENSORS = {
    "succao": ("BH-PSUC", "bar", 0.7, None), "descarga": ("BH-PDESC", "bar", 120, 170),
    "vazao": ("BH-VAZAO", "L/min", 50, None), "rotacao": ("BH-RPM", "rpm", 1700, 1800),
    "corrente": ("BH-CORR", "A", None, 36), "vibracao": ("BH-VIB", "mm/s", None, 4.5),
    "temp_oleo": ("BH-TOLEO", "°C", None, 65), "temp_mancal": ("BH-TMANC", "°C", None, 75),
    "nivel": ("BH-NIVEL", "%", 60, None), "filtro_dp": ("BH-FILTRO", "bar", None, 3.5),
    "eficiencia": ("BH-EFIC", "%", 70, None), "estado": ("BH-ESTADO", "cod", None, None),
}

def seed():
    with SessionLocal() as db:
        company = db.scalar(select(m.Company).limit(1))
        if not company: raise RuntimeError("aguardando o backend criar o banco")
        cid = company.id
        eq = db.scalar(select(m.Equipment).where(m.Equipment.company_id == cid, m.Equipment.equipment_code == "BH-SIM-01"))
        if not eq:
            unit = m.IndustrialUnit(company_id=cid, name="Planta simulada"); db.add(unit); db.flush()
            eq = m.Equipment(company_id=cid, unit_id=unit.id, name="Bomba hidráulica (simulada)", equipment_code="BH-SIM-01", equipment_type="bomba_hidraulica")
            db.add(eq); db.flush()
        ids = {}
        for key, (code, unit_, lo, hi) in SENSORS.items():
            s = db.scalar(select(m.Sensor).where(m.Sensor.equipment_id == eq.id, m.Sensor.code == code))
            if not s:
                s = m.Sensor(company_id=cid, equipment_id=eq.id, code=code, sensor_type=key, unit=unit_, min_limit=lo, max_limit=hi)
                db.add(s); db.flush()
            ids[key] = s.id
        db.commit()
        return ids

class Pump:
    def __init__(self):
        self.fault, self.k, self.oil, self.bearing, self.level = "normal", 0.0, 48.0, 55.0, 85.0

    def set(self, fault):
        if fault in FAULTS and fault != self.fault: self.fault, self.k = fault, 0.0

    def step(self, dt):
        self.k = min(1.0, self.k + dt / 60)  # a falha evolui em 1 minuto
        f = {name: (self.k if name == self.fault else 0.0) for name in FAULTS}
        c, fl, v, r = f["cavitacao"], f["filtro"], f["vazamento"], f["rolamento"]
        n = lambda s: random.gauss(0, s)
        suc = 0.95 - 0.45 * c - 0.1 * fl + n(0.01)
        dp = 1.2 + 4.0 * fl + n(0.05)
        flow = 60 - 14 * v - 8 * c - 4 * fl + n(0.4 + 4 * c)
        pres = 150 - 38 * v - 15 * c + n(1 + 6 * c)
        rpm = 1750 - 20 * r + n(3)
        amps = 31 * (0.3 + 0.7 * pres / 150) + 5 * r + 2 * fl + n(0.2)
        vib = 1.8 + 5 * c + 6 * r + n(0.1 + 0.4 * c)
        lag = min(1.0, dt / 30)  # inércia térmica
        self.oil += (48 + 25 * v + 8 * fl - self.oil) * lag
        self.bearing += (55 + 35 * r - self.bearing) * lag
        self.level = max(40.0, self.level - 0.2 * v * dt) if v else min(85.0, self.level + dt)
        eff = (pres * flow / 600) / (math.sqrt(3) * 380 * amps * 0.85 / 1000) * 100
        out = dict(succao=suc, descarga=pres, vazao=flow, rotacao=rpm, corrente=amps, vibracao=vib,
                   temp_oleo=self.oil + n(0.2), temp_mancal=self.bearing + n(0.2), nivel=self.level,
                   filtro_dp=dp, eficiencia=eff, estado=FAULTS.index(self.fault))
        return {key: round(val, 2) for key, val in out.items()}

def main():
    ids, pump = seed(), Pump()
    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    c.on_connect = lambda cl, *a: cl.subscribe("ig/sim/command", qos=1)
    c.on_message = lambda cl, u, msg: pump.set(msg.payload.decode(errors="ignore"))
    c.connect(os.getenv("MQTT_HOST", "mosquitto"), 1883); c.loop_start()
    while True:
        for key, value in pump.step(2).items():
            c.publish(f"ig/{ids[key]}/telemetry", json.dumps({"value": value}), qos=1)
        time.sleep(2)

if __name__ == "__main__":
    main()
