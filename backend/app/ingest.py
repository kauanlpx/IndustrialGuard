from . import models as m
from sqlalchemy import select

def record(db,s,value,measured_at,metadata=None):
    t=m.Telemetry(company_id=s.company_id,equipment_id=s.equipment_id,sensor_id=s.id,value=value,measured_at=measured_at,metadata_json=metadata)
    db.add(t); severity=None; created=None
    if s.max_limit is not None and value>s.max_limit: severity="critical" if value>s.max_limit*1.1 else "high"
    elif s.min_limit is not None and value<s.min_limit: severity="high"
    if severity and not db.scalar(select(m.Alert).where(m.Alert.sensor_id==s.id,m.Alert.status=="open")):
        a=m.Alert(company_id=s.company_id,equipment_id=s.equipment_id,sensor_id=s.id,alert_type=f"{s.sensor_type.upper()}_OUT_OF_RANGE",severity=severity,description=f"Valor {value} {s.unit} fora dos limites configurados ({s.min_limit}, {s.max_limit}).")
        db.add(a); db.flush(); created=a.id
    db.commit(); return {"accepted":True,"telemetry_id":t.id,"alert_id":created}
