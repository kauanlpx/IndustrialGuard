from datetime import datetime,timedelta,timezone
from jose import jwt,JWTError
from passlib.context import CryptContext
from fastapi import Depends,HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from sqlalchemy import select
from .config import settings
from .database import get_db
from .models import User
pwd=CryptContext(schemes=["bcrypt"],deprecated="auto")
oauth=OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")
def hash_password(p): return pwd.hash(p)
def verify_password(p,h): return pwd.verify(p,h)
def make_token(user):
    exp=datetime.now(timezone.utc)+timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode({"sub":user.id,"exp":exp},settings.secret_key,algorithm="HS256")
def current_user(token:str=Depends(oauth),db:Session=Depends(get_db)):
    try: uid=jwt.decode(token,settings.secret_key,algorithms=["HS256"]).get("sub")
    except JWTError: raise HTTPException(401,"Token inválido ou expirado")
    user=db.get(User,uid)
    if not user or not user.is_active: raise HTTPException(401,"Usuário inativo ou inexistente")
    return user
def admin(user:User=Depends(current_user)):
    if user.role not in ("admin","super_admin"): raise HTTPException(403,"Permissão insuficiente")
    return user
