import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Boolean, DateTime, ForeignKey, Float, Text, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .database import Base
def uid(): return str(uuid.uuid4())
def now(): return datetime.now(timezone.utc)
class Company(Base):
    __tablename__="companies"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    name:Mapped[str]=mapped_column(String(180),nullable=False)
class User(Base):
    __tablename__="users"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    name:Mapped[str]=mapped_column(String(160))
    email:Mapped[str]=mapped_column(String(255),unique=True,index=True)
    password_hash:Mapped[str]=mapped_column(String(255))
    role:Mapped[str]=mapped_column(String(30),default="admin")
    is_active:Mapped[bool]=mapped_column(Boolean,default=True)
class IndustrialUnit(Base):
    __tablename__="industrial_units"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    name:Mapped[str]=mapped_column(String(160))
    location:Mapped[str|None]=mapped_column(String(255))
class Equipment(Base):
    __tablename__="equipment"
    __table_args__=(UniqueConstraint("company_id","equipment_code",name="uq_equipment_company_code"),)
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    unit_id:Mapped[str]=mapped_column(ForeignKey("industrial_units.id"))
    name:Mapped[str]=mapped_column(String(160))
    equipment_code:Mapped[str]=mapped_column(String(80))
    equipment_type:Mapped[str]=mapped_column(String(80),default="motor")
    manufacturer:Mapped[str|None]=mapped_column(String(120))
    model:Mapped[str|None]=mapped_column(String(120))
    status:Mapped[str]=mapped_column(String(30),default="operational")
class Sensor(Base):
    __tablename__="sensors"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    equipment_id:Mapped[str]=mapped_column(ForeignKey("equipment.id"),index=True)
    code:Mapped[str]=mapped_column(String(80))
    sensor_type:Mapped[str]=mapped_column(String(50))
    unit:Mapped[str]=mapped_column(String(20))
    min_limit:Mapped[float|None]=mapped_column(Float)
    max_limit:Mapped[float|None]=mapped_column(Float)
    is_active:Mapped[bool]=mapped_column(Boolean,default=True)
class Telemetry(Base):
    __tablename__="telemetry"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    equipment_id:Mapped[str]=mapped_column(ForeignKey("equipment.id"),index=True)
    sensor_id:Mapped[str]=mapped_column(ForeignKey("sensors.id"),index=True)
    value:Mapped[float]=mapped_column(Float)
    measured_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),index=True)
    received_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)
    metadata_json:Mapped[dict|None]=mapped_column("metadata",JSON)
class Alert(Base):
    __tablename__="alerts"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    equipment_id:Mapped[str]=mapped_column(ForeignKey("equipment.id"),index=True)
    sensor_id:Mapped[str]=mapped_column(ForeignKey("sensors.id"))
    alert_type:Mapped[str]=mapped_column(String(80))
    severity:Mapped[str]=mapped_column(String(20))
    description:Mapped[str]=mapped_column(Text)
    status:Mapped[str]=mapped_column(String(20),default="open")
    created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)
    resolved_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True))
class MaintenanceOrder(Base):
    __tablename__="maintenance_orders"
    id:Mapped[str]=mapped_column(String(36),primary_key=True,default=uid)
    company_id:Mapped[str]=mapped_column(ForeignKey("companies.id"),index=True)
    equipment_id:Mapped[str]=mapped_column(ForeignKey("equipment.id"))
    alert_id:Mapped[str|None]=mapped_column(ForeignKey("alerts.id"))
    title:Mapped[str]=mapped_column(String(180))
    description:Mapped[str|None]=mapped_column(Text)
    priority:Mapped[str]=mapped_column(String(20),default="medium")
    status:Mapped[str]=mapped_column(String(25),default="open")
    created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)
    completed_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True))
