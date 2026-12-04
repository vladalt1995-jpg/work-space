"""Security Rules tests use only the local demo emulator and synthetic identities."""
import urllib.request,urllib.error,json,base64,time,hashlib,os,uuid
project='demo-work-space';root='http://127.0.0.1:8080/v1/projects/'+project+'/databases/(default)/documents'
def token(uid):
 enc=lambda x:base64.urlsafe_b64encode(json.dumps(x,separators=(',',':')).encode()).decode().rstrip('=')
 return enc({'alg':'none','typ':'JWT'})+'.'+enc({'sub':uid,'user_id':uid,'aud':project,'iss':'https://securetoken.google.com/'+project,'iat':int(time.time()),'exp':int(time.time())+3600,'firebase':{'sign_in_provider':'custom'}})+'.'
def value(x):
 if isinstance(x,bool):return {'booleanValue':x}
 if isinstance(x,str):return {'stringValue':x}
 if isinstance(x,int):return {'integerValue':str(x)}
 if isinstance(x,list):return {'arrayValue':{'values':[value(i) for i in x]}}
 return {'mapValue':{'fields':{k:value(v) for k,v in x.items()}}}
def request(path,uid='owner',data=None,method='GET',expected=200):
 headers={'Authorization':'Bearer '+('owner' if uid=='admin' else token(uid)),'Content-Type':'application/json'}
 if uid is None:headers.pop('Authorization')
 raw=json.dumps({'fields':{k:value(v) for k,v in data.items()}}).encode() if data is not None else None
 req=urllib.request.Request(root+'/'+path,data=raw,method=method,headers=headers)
 try:
  with urllib.request.urlopen(req,timeout=20) as response:status=response.status;body=response.read()
 except urllib.error.HTTPError as error:status=error.code;body=error.read()
 assert status==expected,(path,uid,method,status,expected,body[:1500])
 return json.loads(body) if body else {}
space='workspaces/rules-test-'+uuid.uuid4().hex;prefix=lambda p:space+'/'+p
for uid in ['owner','assistant']:
 request(prefix('members/'+uid),'admin',{'role':'editor'},'PATCH')
 request(prefix('relayClients/'+uid),uid,{'uid':uid,'generation':uid+'-generation','build':135,'ready':False},'PATCH')
request(prefix('relayClients/owner'),'assistant',{'uid':'owner','generation':'spoof','build':135,'ready':True},'PATCH',403)
request(prefix('relayClients'),'outsider',expected=403)
request(prefix('relayClients'),None,expected=403)
hash=hashlib.sha256(b'hello').hexdigest();obj='relayObjects/'+hash
metadata={'targets':['assistant','owner'],'bytes':5,'parts':1,'kind':'text','name':'Test','ready':False,'cleaned':False}
request(prefix(obj),'owner',metadata,'PATCH')
request(prefix(obj+'/parts/0'),'owner',{'payload':base64.b64encode(b'hello').decode()},'PATCH')
request(prefix(obj+'/parts/1'),'owner',{'payload':'extra'},'PATCH',403)
request(prefix(obj+'/parts/0'),'assistant',{'payload':'tampered'},'PATCH',403)
request(prefix(obj+'/parts/0'),'outsider',expected=403)
request(prefix(obj+'/parts/0'),'owner',method='DELETE',expected=403)
request(prefix(obj+'/receipts/owner'),'owner',{'generation':'owner-generation'},'PATCH')
request(prefix(obj+'/receipts/assistant'),'owner',{'generation':'assistant-generation'},'PATCH',403)
request(prefix(obj+'/parts/0'),'owner',method='DELETE',expected=403)
request(prefix(obj+'/receipts/assistant'),'assistant',{'generation':'assistant-generation'},'PATCH')
request(prefix(obj+'/requests/assistant'),'assistant',{'generation':'assistant-generation'},'PATCH')
request(prefix(obj+'/parts/0'),'owner',method='DELETE',expected=403)
request(prefix(obj+'/requests/assistant'),'assistant',method='DELETE')
metadata['ready']=True;request(prefix(obj),'owner',metadata,'PATCH')
request(prefix(obj+'/parts/0'),'owner',method='DELETE',expected=403)
metadata['ready']=False;request(prefix(obj),'owner',metadata,'PATCH')
request(prefix(obj+'/parts/0'),'owner',method='DELETE')
metadata['cleaned']=True;request(prefix(obj),'owner',metadata,'PATCH')
# A reinstall invalidates receipts until the new client durably receives the object.
request(prefix('relayClients/assistant'),'assistant',{'uid':'assistant','generation':'new-install','build':135,'ready':False},'PATCH')
metadata.update(cleaned=False,ready=False);request(prefix(obj),'owner',metadata,'PATCH')
request(prefix(obj+'/parts/0'),'owner',{'payload':'aGVsbG8='},'PATCH')
request(prefix(obj+'/parts/0'),'owner',method='DELETE',expected=403)
# Old apps cannot strip the minimum-build gate after migration.
active='b'*64;retired='c'*64
for part in [active,retired]:request(prefix('chunks/'+part),'owner',{'payload':'e30='},'PATCH')
request(prefix('state/current'),'owner',{'schema':1,'chunks':[active],'sha256':'d'*64},'PATCH')
state={'schema':1,'chunks':[active],'sha256':'d'*64,'minBuild':135,'relayMembers':['assistant','owner']}
request(prefix('state/current'),'owner',state,'PATCH')
request(prefix('state/current'),'owner',{'schema':1,'chunks':[active],'sha256':'d'*64},'PATCH',403)
request(prefix('chunks/'+retired),'owner',method='DELETE',expected=403)
for uid in ['owner','assistant']:
 generation='new-install' if uid=='assistant' else 'owner-generation'
 request(prefix('relayClients/'+uid),uid,{'uid':uid,'generation':generation,'build':135,'ready':True},'PATCH')
request(prefix('chunks/'+active),'owner',method='DELETE',expected=403)
request(prefix('chunks/'+retired),'owner',method='DELETE')
request(prefix('state/current'),'outsider',expected=403)
print('PASS: real Firestore Rules, member-only relay, UID/generation ownership, immutable and bounded parts, no early deletion, request/reinstall gates, old-client write rejection, active snapshot protection and retired-chunk cleanup')
