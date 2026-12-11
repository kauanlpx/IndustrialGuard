from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Literal
import logging
import math
import os
import time

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from paho.mqtt import publish
from prometheus_client import Counter, Histogram, make_asgi_app
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from . import models as m
from .auth import admin, current_user, hash_password, make_token, verify_password
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .ingest import record

logger = logging.getLogger("industrial_guard")

REQS = Counter("ig_http_requests_total", "Requisicoes HTTP", ["method", "route", "status"])
LAT = Histogram("ig_http_request_seconds", "Latencia HTTP", ["route"])

WEAK_SECRETS = {"dev-only-change-me", "replace-with-a-long-random-secret-before-use", "changeme", ""}


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AccountUpdateIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    name: str | None = Field(default=None, min_length=2, max_length=160)
    email: EmailStr | None = None
    new_password: str | None = Field(default=None, min_length=8, max_length=128)


class UnitIn(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    location: str | None = Field(default=None, max_length=255)


class EquipmentIn(BaseModel):
    unit_id: str = Field(min_length=1, max_length=36)
    name: str = Field(min_length=1, max_length=160)
    equipment_code: str = Field(min_length=1, max_length=80)
    equipment_type: str = Field(default="motor", min_length=1, max_length=80)
    manufacturer: str | None = Field(default=None, max_length=120)
    model: str | None = Field(default=None, max_length=120)


class EquipmentPatchIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    equipment_type: str | None = Field(default=None, min_length=1, max_length=80)
    manufacturer: str | None = Field(default=None, max_length=120)
    model: str | None = Field(default=None, max_length=120)
    status: Literal["operational", "maintenance", "stopped"] | None = None


class SensorIn(BaseModel):
    equipment_id: str = Field(min_length=1, max_length=36)
    code: str = Field(min_length=1, max_length=80)
    sensor_type: str = Field(min_length=1, max_length=50)
    unit: str = Field(min_length=1, max_length=20)
    min_limit: float | None = None
    max_limit: float | None = None


class TelemetryIn(BaseModel):
    sensor_id: str = Field(min_length=1, max_length=36)
    value: float
    measured_at: datetime
    metadata: dict | None = None


class OrderIn(BaseModel):
    equipment_id: str = Field(min_length=1, max_length=36)
    alert_id: str | None = Field(default=None, max_length=36)
    title: str = Field(min_length=2, max_length=180)
    description: str | None = None
    priority: Literal["low", "medium", "high", "critical"] = "medium"


class StatusIn(BaseModel):
    status: Literal["open", "acknowledged", "resolved"]


class OrderStatusIn(BaseModel):
    status: Literal["open", "in_progress", "completed", "cancelled"]
    description: str | None = None


@asynccontextmanager
async def lifespan(app):
    if settings.secret_key in WEAK_SECRETS or len(settings.secret_key) < 32:
        logger.warning(
            "AVISO DE SEGURANCA: SECRET_KEY fraca ou padrao detectada. "
            "Defina uma SECRET_KEY aleatoria com pelo menos 32 caracteres no .env."
        )
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if not db.scalar(select(m.User).limit(1)):
            c = m.Company(name="Empresa de demonstração")
            db.add(c)
            db.flush()
            db.add(
                m.User(
                    company_id=c.id,
                    name="Administrador",
                    email=settings.bootstrap_admin_email.lower(),
                    password_hash=hash_password(settings.bootstrap_admin_password),
                    role="admin",
                )
            )
            db.commit()
    yield


app = FastAPI(title="INDUSTRIAL GUARD API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",") if x.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
P = "/api/v1"
app.mount("/metrics", make_asgi_app())


@app.middleware("http")
async def observe(request, call_next):
    start = time.perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        route = getattr(request.scope.get("route"), "path", "outros")
        REQS.labels(request.method, route, status).inc()
        LAT.labels(route).observe(time.perf_counter() - start)


def owned(db, model, obj_id, company_id):
    obj = db.get(model, obj_id)
    if not obj or obj.company_id != company_id:
        raise HTTPException(404, "Registro não encontrado")
    return obj


def equip_out(x):
    return {
        "id": x.id,
        "unit_id": x.unit_id,
        "name": x.name,
        "equipment_code": x.equipment_code,
        "equipment_type": x.equipment_type,
        "manufacturer": x.manufacturer,
        "model": x.model,
        "status": x.status,
    }


def sensor_out(x):
    return {
        "id": x.id,
        "equipment_id": x.equipment_id,
        "code": x.code,
        "sensor_type": x.sensor_type,
        "unit": x.unit,
        "min_limit": x.min_limit,
        "max_limit": x.max_limit,
        "is_active": x.is_active,
    }


def alert_out(x):
    return {
        "id": x.id,
        "equipment_id": x.equipment_id,
        "sensor_id": x.sensor_id,
        "alert_type": x.alert_type,
        "severity": x.severity,
        "description": x.description,
        "status": x.status,
        "created_at": x.created_at.isoformat(),
    }


def order_out(x):
    return {
        "id": x.id,
        "equipment_id": x.equipment_id,
        "alert_id": x.alert_id,
        "title": x.title,
        "description": x.description,
        "priority": x.priority,
        "status": x.status,
        "created_at": x.created_at.isoformat(),
        "completed_at": x.completed_at.isoformat() if x.completed_at else None,
    }


def user_out(u: m.User):
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "company_id": u.company_id,
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post(P + "/auth/login")
def login(d: Login, db: Session = Depends(get_db)):
    normalized_email = d.email.strip().lower()
    u = db.scalar(select(m.User).where(func.lower(m.User.email) == normalized_email))
    if not u or not u.is_active or not verify_password(d.password, u.password_hash):
        raise HTTPException(401, "E-mail ou senha inválidos")
    return {"access_token": make_token(u), "token_type": "bearer"}


@app.get(P + "/auth/me")
def me(u: m.User = Depends(current_user)):
    return user_out(u)


@app.patch(P + "/auth/me")
def update_me(
    d: AccountUpdateIn,
    db: Session = Depends(get_db),
    u: m.User = Depends(current_user),
):
    if not verify_password(d.current_password, u.password_hash):
        raise HTTPException(401, "Senha atual incorreta")
    if d.name is not None:
        u.name = d.name.strip()
    if d.email is not None:
        new_email = d.email.strip().lower()
        existing = db.scalar(
            select(m.User).where(func.lower(m.User.email) == new_email, m.User.id != u.id)
        )
        if existing:
            raise HTTPException(409, "Este e-mail já está em uso")
        u.email = new_email
    if d.new_password is not None:
        u.password_hash = hash_password(d.new_password)
    db.commit()
    db.refresh(u)
    return user_out(u)


@app.post(P + "/units")
def add_unit(d: UnitIn, db: Session = Depends(get_db), u: m.User = Depends(admin)):
    x = m.IndustrialUnit(company_id=u.company_id, **d.model_dump())
    db.add(x)
    db.commit()
    db.refresh(x)
    return {"id": x.id, "name": x.name, "location": x.location}


@app.get(P + "/units")
def units(db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    return [
        {"id": x.id, "name": x.name, "location": x.location}
        for x in db.scalars(
            select(m.IndustrialUnit).where(m.IndustrialUnit.company_id == u.company_id)
        ).all()
    ]


@app.post(P + "/equipment")
def add_equipment(d: EquipmentIn, db: Session = Depends(get_db), u: m.User = Depends(admin)):
    owned(db, m.IndustrialUnit, d.unit_id, u.company_id)
    x = m.Equipment(company_id=u.company_id, **d.model_dump())
    db.add(x)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, "Código duplicado ou dados inválidos")
    db.refresh(x)
    return equip_out(x)


@app.get(P + "/equipment")
def equipment(db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    return [
        equip_out(x)
        for x in db.scalars(
            select(m.Equipment).where(m.Equipment.company_id == u.company_id)
        ).all()
    ]


@app.patch(P + "/equipment/{oid}")
def edit_equipment(
    oid: str,
    d: EquipmentPatchIn,
    db: Session = Depends(get_db),
    u: m.User = Depends(admin),
):
    x = owned(db, m.Equipment, oid, u.company_id)
    updates = d.model_dump(exclude_unset=True)
    for k, v in updates.items():
        if v is not None or k in ("manufacturer", "model"):
            setattr(x, k, v)
    db.commit()
    db.refresh(x)
    return equip_out(x)


@app.delete(P + "/equipment/{oid}")
def del_equipment(oid: str, db: Session = Depends(get_db), u: m.User = Depends(admin)):
    x = owned(db, m.Equipment, oid, u.company_id)
    if db.scalar(select(m.Sensor).where(m.Sensor.equipment_id == oid)):
        raise HTTPException(409, "Remova/desative os sensores associados antes de excluir")
    db.delete(x)
    db.commit()
    return {"deleted": True}


@app.post(P + "/sensors")
def add_sensor(d: SensorIn, db: Session = Depends(get_db), u: m.User = Depends(admin)):
    owned(db, m.Equipment, d.equipment_id, u.company_id)
    if d.min_limit is not None and not math.isfinite(d.min_limit):
        raise HTTPException(422, "Limite mínimo inválido")
    if d.max_limit is not None and not math.isfinite(d.max_limit):
        raise HTTPException(422, "Limite máximo inválido")
    if d.min_limit is not None and d.max_limit is not None and d.min_limit >= d.max_limit:
        raise HTTPException(422, "Limite mínimo deve ser menor que o máximo")
    x = m.Sensor(company_id=u.company_id, **d.model_dump())
    db.add(x)
    db.commit()
    db.refresh(x)
    return sensor_out(x)


@app.get(P + "/sensors")
def sensors(db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    return [
        sensor_out(x)
        for x in db.scalars(select(m.Sensor).where(m.Sensor.company_id == u.company_id)).all()
    ]


@app.post(P + "/telemetry")
def ingest(d: TelemetryIn, db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    s = owned(db, m.Sensor, d.sensor_id, u.company_id)
    if not s.is_active:
        raise HTTPException(409, "Sensor inativo")
    if not math.isfinite(d.value):
        raise HTTPException(422, "Valor de telemetria inválido")
    if d.measured_at.tzinfo is None:
        raise HTTPException(422, "Informe data com fuso horário")
    return record(db, s, d.value, d.measured_at, d.metadata)


@app.get(P + "/telemetry")
def telemetry(
    equipment_id: str | None = None,
    limit: int = Query(100, ge=1, le=1000),
    db: Session = Depends(get_db),
    u: m.User = Depends(current_user),
):
    q = select(m.Telemetry).where(m.Telemetry.company_id == u.company_id)
    if equipment_id:
        q = q.where(m.Telemetry.equipment_id == equipment_id)
    return [
        {
            "id": x.id,
            "equipment_id": x.equipment_id,
            "sensor_id": x.sensor_id,
            "value": x.value,
            "measured_at": x.measured_at.isoformat(),
        }
        for x in db.scalars(q.order_by(desc(m.Telemetry.measured_at)).limit(limit)).all()
    ]


@app.get(P + "/alerts")
def alerts(
    status: str | None = None,
    db: Session = Depends(get_db),
    u: m.User = Depends(current_user),
):
    q = select(m.Alert).where(m.Alert.company_id == u.company_id)
    if status:
        q = q.where(m.Alert.status == status)
    return [
        alert_out(x)
        for x in db.scalars(q.order_by(desc(m.Alert.created_at))).all()
    ]


@app.patch(P + "/alerts/{oid}")
def set_alert(
    oid: str,
    d: StatusIn,
    db: Session = Depends(get_db),
    u: m.User = Depends(current_user),
):
    x = owned(db, m.Alert, oid, u.company_id)
    x.status = d.status
    if d.status == "resolved":
        x.resolved_at = datetime.now(timezone.utc)
    db.commit()
    return alert_out(x)


@app.post(P + "/maintenance-orders")
def add_order(d: OrderIn, db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    owned(db, m.Equipment, d.equipment_id, u.company_id)
    if d.alert_id:
        owned(db, m.Alert, d.alert_id, u.company_id)
    x = m.MaintenanceOrder(company_id=u.company_id, **d.model_dump())
    db.add(x)
    db.commit()
    db.refresh(x)
    return order_out(x)


@app.get(P + "/maintenance-orders")
def orders(db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    return [
        order_out(x)
        for x in db.scalars(
            select(m.MaintenanceOrder)
            .where(m.MaintenanceOrder.company_id == u.company_id)
            .order_by(desc(m.MaintenanceOrder.created_at))
        ).all()
    ]


@app.patch(P + "/maintenance-orders/{oid}")
def set_order(
    oid: str,
    d: OrderStatusIn,
    db: Session = Depends(get_db),
    u: m.User = Depends(current_user),
):
    x = owned(db, m.MaintenanceOrder, oid, u.company_id)
    x.status = d.status
    if d.description is not None:
        x.description = d.description
    if d.status == "completed":
        x.completed_at = datetime.now(timezone.utc)
    db.commit()
    return order_out(x)


@app.get(P + "/dashboard/overview")
def dashboard(db: Session = Depends(get_db), u: m.User = Depends(current_user)):
    def count(model, *conds):
        return (
            db.scalar(
                select(func.count())
                .select_from(model)
                .where(model.company_id == u.company_id, *conds)
            )
            or 0
        )

    return {
        "equipment_total": count(m.Equipment),
        "sensor_total": count(m.Sensor),
        "open_alerts": count(m.Alert, m.Alert.status == "open"),
        "critical_alerts": count(
            m.Alert, m.Alert.status == "open", m.Alert.severity == "critical"
        ),
        "open_maintenance_orders": count(
            m.MaintenanceOrder, m.MaintenanceOrder.status.in_(["open", "in_progress"])
        ),
    }


class FaultIn(BaseModel):
    fault: Literal["normal", "cavitacao", "filtro", "vazamento", "rolamento"]


@app.post(P + "/simulator/fault")
def simulator_fault(d: FaultIn, u: m.User = Depends(admin)):
    try:
        publish.single("ig/sim/command", d.fault, qos=1, retain=True, hostname=os.getenv("MQTT_HOST", "mosquitto"))
    except OSError:
        raise HTTPException(503, "Broker MQTT indisponível")
    return {"fault": d.fault}
