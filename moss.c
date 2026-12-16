/* moss.c — moss colonises a landscape built from this box's real CPU
   temperature history. C + zlib, hand-rolled PNG output.            */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#include <zlib.h>

#define W 384
#define H 216
#define N (W*H)
#define TICKS 240
#define REND 5          /* render every REND ticks */
#define NF (TICKS/REND) /* number of frames */

static uint32_t crct[256];
static void crcinit(void){ for(uint32_t n=0;n<256;n++){ uint32_t c=n;
    for(int k=0;k<8;k++) c=(c&1)?0xEDB88320u^(c>>1):c>>1; crct[n]=c; } }
static uint32_t crc32b(const uint8_t*d,size_t n){ uint32_t c=0xFFFFFFFFu;
    for(size_t i=0;i<n;i++) c=crct[(c^d[i])&0xFF]^(c>>8); return c^0xFFFFFFFFu; }
static void wr32(FILE*f,uint32_t v){ uint8_t b[4]={v>>24,v>>16,v>>8,v};
    fwrite(b,1,4,f); }
static void chunk(FILE*f,const char*type,const uint8_t*d,size_t n){
    wr32(f,(uint32_t)n); fwrite(type,1,4,f); if(n)fwrite(d,1,n,f);
    uint32_t c=0xFFFFFFFFu;
    for(int i=0;i<4;i++) c=crct[(c^type[i])&0xFF]^(c>>8);
    for(size_t i=0;i<n;i++) c=crct[(c^d[i])&0xFF]^(c>>8);
    wr32(f,c^0xFFFFFFFFu);
}
static void save_png(const char*path,const uint8_t*rgb){
    FILE*f=fopen(path,"wb"); if(!f){perror(path);exit(1);}
    uint8_t sig[8]={137,80,78,71,13,10,26,10}; fwrite(sig,1,8,f);
    uint8_t ih[13];
    ih[0]=W>>24; ih[1]=W>>16; ih[2]=W>>8; ih[3]=W;
    ih[4]=H>>24; ih[5]=H>>16; ih[6]=H>>8; ih[7]=H;
    ih[8]=8; ih[9]=2; ih[10]=0; ih[11]=0; ih[12]=0;
    chunk(f,"IHDR",ih,13);
    size_t rawlen=(size_t)H*(1+W*3);
    uint8_t*raw=malloc(rawlen);
    for(int y=0;y<H;y++){ raw[y*(1+W*3)]=0;
        memcpy(raw+y*(1+W*3)+1, rgb+(size_t)y*W*3, W*3); }
    uLongf clen=compressBound(rawlen); uint8_t*comp=malloc(clen);
    compress2(comp,&clen,raw,rawlen,6);
    chunk(f,"IDAT",comp,clen);
    chunk(f,"IEND",NULL,0);
    free(raw); free(comp); fclose(f);
}



/* ---------- output dir ---------- */
#include <sys/stat.h>
#include <sys/types.h>
static const char*outdir="frames";
static void mkdirs(void){ mkdir(outdir,0755); }

/* ---------- rng ---------- */
static uint32_t rs_;
static void rngseed(uint32_t s){ rs_=s? s:1u; }
static uint32_t rnd(void){ rs_^=rs_<<13; rs_^=rs_>>17; rs_^=rs_<<5; return rs_; }
static float frand(void){ return (rnd()>>8)*(1.0f/16777216.0f); }

/* ---------- terrain from real CSV ---------- */
static float hgt[N], wet[N], moss[N];
static float tmin=1e9, tmax=-1e9;

static void load_terrain(const char*csv){
    float t[8192]; int nt=0;
    FILE*f=fopen(csv,"r"); if(!f){perror(csv);exit(1);}
    char ln[256];
    while(fgets(ln,sizeof ln,f)&&nt<8192){
        char*c1=strchr(ln,','); if(!c1)continue;
        char*c2=strchr(c1+1,','); if(!c2)continue;
        t[nt++]=atof(c2+1);
    }
    fclose(f);
    for(int i=0;i<nt;i++){ if(t[i]<tmin)tmin=t[i]; if(t[i]>tmax)tmax=t[i]; }
    fprintf(stderr,"csv %d rows  %.1f..%.1fC\n",nt,tmin,tmax);
    for(int x=0;x<W;x++){
        float fx=(float)x/(W-1)*(nt-1);
        int i=(int)fx; float fr=fx-i;
        float tv=t[i]*(1-fr)+t[(i+1<nt)?i+1:i]*fr;
        float e=(tv-tmin)/((tmax-tmin)+1e-6f);      /* 0..1 */
        e=e*e;   /* exaggerate: warm columns tower, cool columns stay low */
        for(int y=0;y<H;y++){
            float fy=(float)y/(H-1);
            /* elevation falls from peaks (top) to valley floor (bottom) */
            float prof=0.10f+0.90f*(1.0f-fy);
            float edge=0.15f+0.85f*e;   /* warm columns tower */
            hgt[y*W+x]=prof*edge;
        }
    }
    /* horizontal smoothing */
    static float h2[N];
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        float s=0;int c=0;
        for(int d=-4;d<=4;d++){int xx=x+d;
            if(xx>=0&&xx<W){s+=hgt[y*W+xx];c++;}}
        h2[y*W+x]=s/c;
    }
    memcpy(hgt,h2,sizeof h2);
    /* terrain texture: one smooth noise octave */
    static float nz[N];
    for(int i=0;i<N;i++) nz[i]=frand();
    static float n2[N];
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        float s=0;int c=0;
        for(int dy=-2;dy<=2;dy++)for(int dx=-2;dx<=2;dx++){
            int xx=x+dx,yy=y+dy;
            if(xx>=0&&xx<W&&yy>=0&&yy<H){s+=nz[yy*W+xx];c++;}
        }
        n2[y*W+x]=s/c;
    }
    for(int i=0;i<N;i++){
        float t=(n2[i]-0.5f)*0.16f;   /* +/- 0.08 */
        hgt[i]+=t; if(hgt[i]<0)hgt[i]=0; if(hgt[i]>1)hgt[i]=1;
    }
    /* moisture: spatially-correlated field (pools, not static) */
    for(int i=0;i<N;i++) wet[i]=frand();
    static float w2[N];
    for(int pass=0;pass<3;pass++){
        for(int y=0;y<H;y++)for(int x=0;x<W;x++){
            float s=0;int c=0;
            for(int dy=-2;dy<=2;dy++)for(int dx=-2;dx<=2;dx++){
                int xx=x+dx,yy=y+dy;
                if(xx>=0&&xx<W&&yy>=0&&yy<H){s+=wet[yy*W+xx];c++;}
            }
            w2[y*W+x]=s/c;
        }
        memcpy(wet,w2,sizeof w2);
    }
    float wmin=1e9,wmax=-1e9;
    for(int i=0;i<N;i++){ if(wet[i]<wmin)wmin=wet[i]; if(wet[i]>wmax)wmax=wet[i]; }
    for(int i=0;i<N;i++){
        float wn=(wet[i]-wmin)/(wmax-wmin+1e-6f);
        wet[i]=wn*(1.0f-0.6f*hgt[i]);   /* water pools low */
    }
}

/* ---------- the colonisation ---------- */
static uint8_t occ[N];      /* occupied by moss */
static int newborn[4*N];    /* ring buffer of births this tick */
static int nborn=0;

static void seed_moss(int n){
    for(int k=0;k<n;k++){
        int i=(int)(frand()*N);
        if(!occ[i] && hgt[i]>0.03f){ occ[i]=1; moss[i]=1.0f; newborn[nborn++]=i; }
    }
}

static const int dx4[4]={1,-1,0,0};
static const int dy4[4]={0,0,1,-1};

static void step(int tickn){
    int born[4*N]; int nb=0;
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        int i=y*W+x;
        if(!occ[i]||moss[i]<=0) continue;
        /* spread attempt: pick a neighbour, root if hospitable */
        int k=(int)(frand()*4);
        int nx=x+dx4[k], ny=y+dy4[k];
        if(nx<0||nx>=W||ny<0||ny>=H) continue;
        int j=ny*W+nx;
        if(occ[j]) continue;
        float rise=hgt[j]-hgt[i];
        float alt=hgt[j];
        if(alt>0.58f) continue;                    /* bare peaks: too cold, too dry */
        float need=0.18f+0.75f*alt;                /* higher ground needs more water */
        if(wet[j]>need && frand() < 0.38f - rise*0.8f){
            if(frand()<0.9f){ occ[j]=1; moss[j]=0.35f+0.4f*frand(); born[nb++]=j; }
        }
    }
    /* boulders: occasionally a steep face rolls into the valley */
    for(int k=0;k<60;k++){
        int i=(int)(frand()*N);
        int y=i/W;
        if(y+1>=H) continue;
        float dh=hgt[i]-hgt[i+W];
        if(dh>0.045f && frand()<0.5f){
            hgt[i+W]+=dh*0.5f;      /* deposit below */
            hgt[i]-=dh*0.5f;        /* erode here */
            if(occ[i]){ occ[i]=0; moss[i]=0; }
            if(occ[i+W]) moss[i+W]+=0.5f; /* moss survives burial, thickens */
        }
    }
    /* growth toward full cover */
    for(int b=0;b<nb;b++){ int i=born[b]; (void)i; }
    for(int i=0;i<N;i++){
        if(occ[i]&&moss[i]<1.0f){
            float g=0.02f+0.03f*wet[i];
            moss[i]+=g; if(moss[i]>1.0f)moss[i]=1.0f;
        }
    }
    nborn=0;
    for(int b=0;b<nb;b++) newborn[nborn++]=born[b];
}

/* ---------- renderer ---------- */
static float lerp(float a,float b,float t){ return a+(b-a)*t; }
static void render(const char*path,int tickn){
    static uint8_t rgb[N*3];
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        int i=y*W+x;
        float e=hgt[i], m=moss[i], w=wet[i];
        /* hillshade: light from NW */
        float gx= hgt[y*W+(x<W-1?x+1:x)] - hgt[y*W+(x>0?x-1:x)];
        float gy= hgt[(y<H-1?y+1:y)*W+x] - hgt[(y>0?y-1:y)*W+x];
        float shade=0.9f - (gx+gy)*2.2f;
        if(shade<0.55f)shade=0.55f; if(shade>1.25f)shade=1.25f;
        float r,g,b;
        if(e<0.06f){ /* valley floor: pale rock */
            r=lerp(0.52f,0.62f,e/0.06f); g=r*0.96f; b=r*0.90f;
        } else {
            /* stone: dark at height, warmer in mid bands */
            float t=(e-0.06f)/0.94f;
            r=lerp(0.62f,0.30f,t); g=lerp(0.58f,0.28f,t); b=lerp(0.55f,0.32f,t);
        }
        /* moisture darkens stone */
        r*=1.0f-0.15f*w; g*=1.0f-0.15f*w; b*=1.0f-0.10f*w;
        if(m>0){ /* moss: dry pale sage to lush deep green by wetness */
            float mm=(m<1?m:1);
            float mr=lerp(0.45f,0.22f,w), mg=lerp(0.60f,0.66f,w), mb=lerp(0.32f,0.20f,w);
            r=lerp(r,mr,mm); g=lerp(g,mg,mm); b=lerp(b,mb,mm);
        }
        r*=shade; g*=shade; b*=shade;
        if(r>1)r=1; if(g>1)g=1; if(b>1)b=1;
        int px=(y*W+x)*3;
        rgb[px]=(uint8_t)(r*255); rgb[px+1]=(uint8_t)(g*255); rgb[px+2]=(uint8_t)(b*255);
    }
    /* waterline: valley lakes where moisture saturates */
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
        int i=y*W+x;
        if(wet[i]>0.82f && hgt[i]<0.06f){
            int px=(y*W+x)*3;
            rgb[px]=(uint8_t)(0.25f*255); rgb[px+1]=(uint8_t)(0.45f*255); rgb[px+2]=(uint8_t)(0.60f*255);
        }
    }
    /* seed eggs in first frame: bright cream dots where moss will start */
    if(tickn==0){
        for(int b=0;b<nborn;b++){
            int i=newborn[b];
            int px=i*3;
            rgb[px]=(uint8_t)(255); rgb[px+1]=(uint8_t)(240); rgb[px+2]=(uint8_t)(180);
        }
    }
    save_png(path,rgb);
}

int main(int argc,char**argv){
    crcinit();
    rngseed(argc>2?(uint32_t)atoi(argv[2]):1726u);
    load_terrain(argc>1?argv[1]:"/home/agent/wallpaper/log/2026-12-15.csv");
    seed_moss(260);
    char path[256];
    mkdirs();
    snprintf(path,sizeof path,"%s/frame000.png",outdir);
    render(path,0);
    for(int t=1;t<=TICKS;t++){
        step(t);
        if(t%REND==0){
            snprintf(path,sizeof path,"%s/frame%03d.png",outdir,t/REND);
            render(path,t);
            fprintf(stderr,"frame %d (tick %d)\n",t/REND,t);
        }
    }
    fprintf(stderr,"done\n");
    return 0;
}
