"""開場音樂「古老里拉琴」（D-118，使用者選定）→ web/audio/opening.mp3：python3 tools/make_music.py（需要 numpy、ffmpeg）
曲調自編、聲音全部由程式合成，沒有用任何錄音或音色檔。每段 44.64 秒，尾音疊回開頭，可以無縫重播。"""
import numpy as np, subprocess, wave, os
SR=44100; rng=np.random.default_rng(7); O=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'web','audio','')
hz=lambda m:440*2**((m-69)/12)
NM={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def N(s): return 12*(int(s[-1])+1)+NM[s[0]]+(s.count('#')-s[1:].count('b'))
def env(n,a,r):
    e=np.ones(n); A=min(int(a*SR),n//2); R=min(int(r*SR),n//2); e[:A]=np.sin(np.linspace(0,np.pi/2,A))**2; e[-R:]*=np.cos(np.linspace(0,np.pi/2,R))**2; return e
def pluck(m,d,br=.5,T=1.2):
    n=int(d*SR); t=np.arange(n)/SR; f=hz(m); T*=2**((62-m)/30); s=np.zeros(n)
    for k in range(1,9):
        if f*k<16000: s+=br**(k-1)/k*np.sin(2*np.pi*f*k*np.sqrt(1+.0002*k*k)*t)*np.exp(-t*np.sqrt(k)/T)
    return s*env(n,.004,.2)
def pad(ms,d,form=None,cut=1400):
    n=int(d*SR); t=np.arange(n)/SR; L=np.zeros(n); R=np.zeros(n)
    for m in ms:
        for v in range(5):
            f=hz(m)*(1+rng.uniform(-.0035,.0035)); drift=1+.0018*np.sin(2*np.pi*rng.uniform(.1,.3)*t+rng.uniform(0,6))
            if form: drift*=1+.0045*np.sin(2*np.pi*rng.uniform(4.4,5.4)*t+rng.uniform(0,6))
            ph=2*np.pi*np.cumsum(f*drift)/SR+rng.uniform(0,6); s=np.zeros(n)
            for k in range(1,20):
                fk=f*k
                if fk>5000: break
                a=1/k**1.1
                a*= (sum(g*np.exp(-((fk-c)/w)**2) for c,w,g in form)+.03) if form else 1/(1+(fk/cut)**4)
                s+=a*np.sin(k*ph+rng.uniform(0,6))
            p=rng.uniform(.15,.85); L+=s*(1-p); R+=s*p
    e=env(n,min(1.3,d/3),min(1.6,d/3)); return np.stack([L*e,R*e])/len(ms)
class Mix:
    def __init__(s,sec): s.sec=sec; s.x=np.zeros((2,int((sec+9)*SR))); s.w=np.zeros_like(s.x)
    def add(s,sig,t,g,pan=.5,wet=.5):
        i=max(0,int(t*SR)); sig=np.stack([sig*(1-pan)*1.4,sig*pan*1.4]) if sig.ndim==1 else sig; n=min(sig.shape[1],s.x.shape[1]-i); s.x[:,i:i+n]+=g*sig[:,:n]; s.w[:,i:i+n]+=g*wet*sig[:,:n]
    def out(s,name,rt=2.6,lp=5000):
        n=int(4*SR); t=np.arange(n)/SR; M=s.x.shape[1]+n; f=np.fft.rfftfreq(M,1/SR); y=s.x.copy()
        for c in range(2):
            ir=rng.normal(size=n)*10**(-3*t/rt)*np.clip(t/.025,0,1); ir/=np.sqrt((ir**2).sum())
            y[c]+=np.fft.irfft(np.fft.rfft(s.w[c],M)*np.fft.rfft(ir,M)/(1+(f/lp)**2),M)[:y.shape[1]]
        L=int(s.sec*SR); z=y[:,:L].copy(); tail=y[:,L:]; z[:,:tail.shape[1]]+=tail          # 尾音疊回開頭，循環時聽不出接縫
        z/=abs(z).max()/.7; rms=np.sqrt((z**2).mean()); z*=min(.085/rms,1/.7*.95)
        w=wave.open(O+name+'.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(z.T,-1,1)*32767).astype('<i2').tobytes()); w.close()
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',O+name+'.wav','-b:a','96k',O+name+'.mp3'],check=True)
        os.remove(O+name+'.wav'); print(name,round(s.sec,1),'s peak',round(float(abs(z).max()),2),'rms',round(float(np.sqrt((z**2).mean())),3),os.path.getsize(O+name+'.mp3')//1024,'KB')
def seq(line,bar,beat):          # "音名:拍數 …"，| 分小節，-=休止
    t=0; out=[]
    for b in line.split('|'):
        u=0
        for w in b.split():
            a,d=w.split(':'); d=float(d)
            if a!='-': out.append((t+u*beat,d*beat,N(a)))
            u+=d
        assert abs(u-bar)<1e-6,(b,u); t+=bar*beat
    return out,t
hum=lambda s=.012:rng.normal(0,s)
# 丁 古老里拉琴（D 多利亞調式，稀疏的單音）
bt=.62; mel,T=seq("D4:3 A4:1 G4:1 F4:1|E4:2 F4:1 D4:3|A4:3 C5:1 B4:1 A4:1|G4:2 A4:4|D5:3 C5:1 B4:1 A4:1|B4:2 G4:1 A4:3|F4:2 G4:1 E4:3|D4:6|A4:2 D5:1 E5:3|D5:1 C5:1 A4:4|G4:2 F4:1 E4:2 C4:1|D4:6",6,bt)
X=Mix(T)
for i,(a,b) in enumerate([(38,45),(36,43),(38,45),(43,50),(38,45),(43,50),(41,48),(38,45),(38,45),(41,48),(36,43),(38,45)]):
    X.add(pad([a,b],6*bt+1.8,cut=420),i*6*bt-.3,.20,wet=.5)
    X.add(pluck(a+12,4,.55,1.6),i*6*bt+hum(),.24,.42,.5); X.add(pluck(b+12,3.4,.5,1.4),i*6*bt+3*bt+hum(),.13,.6,.5)
for t,d,m in mel: X.add(pluck(m,4,.66,1.5),t+hum(.02),.34,.5,.6)
X.out('opening',3.2,4500)
