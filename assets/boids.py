import random, math
W=H=900; N=240
FRAMES=1
STEPS=400
boids=[(random.uniform(0,W),random.uniform(0,H),
        random.uniform(-1,1),random.uniform(-1,1)) for _ in range(N)]
def norm(x,y):
    m=math.hypot(x,y) or 1.0
    return x/m,y/m
img=[[0]*W for _ in range(H)]
for step in range(STEPS):
    new=[]
    for i,(x,y,vx,vy) in enumerate(boids):
        cx=cy=avx=avy=0.0; sep_x=sep_y=0.0
        for j,(ox,oy,ovx,ovy) in enumerate(boids):
            if i==j: continue
            dx,dy=ox-x,oy-y
            d2=dx*dx+dy*dy
            if d2<80**2:
                cx+=ox; cy+=oy; avx+=ovx; avy+=ovy
                if d2<18**2 and d2>0:
                    d=math.sqrt(d2); sep_x-=dx/d; sep_y-=dy/d
        n=cx+cy and 1 or 0
        vx2,vy2=vx,vy
        if n:
            ax,ay=norm(cx/n-x,cy/n-y); vx2+=ax*0.05; vy2+=ay*0.05      # cohesion
            vx2+=avx/n*0.05-vx*0.05; vy2+=avy/n*0.05-vy*0.05           # alignment
        if sep_x or sep_y:
            sx,sy=norm(sep_x,sep_y); vx2+=sx*0.3; vy2+=sy*0.3          # separation
        # gentle pull toward centre keeps the flock on the canvas
        vx2+=(W/2-x)*0.00005; vy2+=(H/2-y)*0.00005
        vx2,vy2=norm(vx2,vy2)
        sp=2.2
        new.append((x+vx2*sp,y+vy2*sp,vx2,vy2))
    boids=new
    if step>STEPS-40:  # only the last 160 steps leave trails
        for (x,y,vx,vy) in boids:
            ix,iy=int(x)%W,int(y)%H
            for k in range(2):
                px,py=int(x+vx*k)%W,int(y+vy*k)%H
                img[py][px]=1
with open("swarm.pgm","w") as f:
    f.write("P2\n%d %d\n1\n"%(W,H))
    f.write("\n".join(" ".join(map(str,row)) for row in img))
print("done, N=%d steps=%d"%(N,STEPS))
