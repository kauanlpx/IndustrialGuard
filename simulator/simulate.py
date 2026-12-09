import argparse,random,time,requests
from datetime import datetime,timezone
p=argparse.ArgumentParser()
p.add_argument('--api',default='http://localhost:8000');p.add_argument('--token',required=True);p.add_argument('--sensor-id',required=True);p.add_argument('--interval',type=float,default=3);p.add_argument('--anomaly-every',type=int,default=20)
a=p.parse_args();n=0
print('Simulador ativo. Ctrl+C encerra.')
while True:
 n+=1;v=random.uniform(55,72)
 if a.anomaly_every and n%a.anomaly_every==0:v=random.uniform(92,105)
 payload={'sensor_id':a.sensor_id,'value':round(v,2),'measured_at':datetime.now(timezone.utc).isoformat(),'metadata':{'source':'simulator','sequence':n}}
 try:
  r=requests.post(a.api+'/api/v1/telemetry',json=payload,headers={'Authorization':'Bearer '+a.token},timeout=10);print(r.status_code,payload['value'],r.text[:160])
 except requests.RequestException as e:print('Falha:',e)
 time.sleep(a.interval)
