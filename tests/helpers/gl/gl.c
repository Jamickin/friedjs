// Runs real OpenGL ES 3 calls from Node, on Mesa's software card, for checking fried-card. x86-64 only: whole numbers and
// fractions travel in registers of their own, so one shape of call fits every function used here.
#include <node_api.h>
#include <X11/Xlib.h>
#include <dlfcn.h>
#include <string.h>
#include <stdlib.h>
typedef void* (*GPA)(const char*); static GPA gpa; static Display* d; static unsigned long pbuf; static void* lib;
typedef long (*Any)(long,long,long,long,long,long,long,long,long,long,long,float,float,float,float);
static napi_value open_(napi_env e, napi_callback_info i){ d=XOpenDisplay(0); int ok=0; if(d){ lib=dlopen("libGL.so.1",RTLD_NOW|RTLD_GLOBAL); gpa=(GPA)dlsym(lib,"glXGetProcAddress");
 void**(*choose)(Display*,int,const int*,int*)=dlsym(lib,"glXChooseFBConfig"); int at[]={0x8010,1|4,0x8011,1,8,8,9,8,10,8,11,8,0},n=0; void**c=choose(d,0,at,&n);
 void*(*mk)(Display*,void*,void*,int,const int*)=gpa("glXCreateContextAttribsARB"); int ca[]={0x2091,3,0x2092,0,0x9126,4,0}; void*x=mk(d,c[0],0,1,ca);
 unsigned long(*pb)(Display*,void*,const int*)=dlsym(lib,"glXCreatePbuffer"); int pa[]={0x8041,16,0x8040,16,0}; pbuf=pb(d,c[0],pa); int(*cur)(Display*,unsigned long,unsigned long,void*)=dlsym(lib,"glXMakeContextCurrent"); ok=cur(d,pbuf,pbuf,x);} napi_value r; napi_get_boolean(e,ok,&r); return r; }
static napi_value fn(napi_env e, napi_callback_info i){ size_t n=1; napi_value a[1]; char s[80]; size_t l; napi_get_cb_info(e,i,&n,a,0,0); napi_get_value_string_utf8(e,a[0],s,80,&l); napi_value r; napi_create_bigint_int64(e,(int64_t)gpa(s),&r); return r; }
// call(address, kinds, ...args): i whole number, f fraction, p typed array (or null), s text
static int wide;
static napi_value call(napi_env e, napi_callback_info info){ size_t n=14; napi_value a[14]; napi_get_cb_info(e,info,&n,a,0,0); int64_t addr; bool lossless; napi_get_value_bigint_int64(e,a[0],&addr,&lossless); char k[16]; size_t l; napi_get_value_string_utf8(e,a[1],k,16,&l);
 long q[11]={0}; float f[4]={0}; int qi=0,fi=0; char* freeit=0;
 for(size_t j=0;j<l;j++){ napi_value v=a[j+2]; if(k[j]=='i'){ int64_t x; napi_get_value_int64(e,v,&x); q[qi++]=x; } else if(k[j]=='f'){ double x; napi_get_value_double(e,v,&x); f[fi++]=(float)x; }
  else if(k[j]=='s'){ size_t m; napi_get_value_string_utf8(e,v,0,0,&m); freeit=malloc(m+1); napi_get_value_string_utf8(e,v,freeit,m+1,&m); q[qi++]=(long)freeit; }
  else { napi_valuetype t; napi_typeof(e,v,&t); if(t==napi_null||t==napi_undefined) q[qi++]=0; else { napi_typedarray_type y; size_t len,off; void* p; napi_value ab; napi_get_typedarray_info(e,v,&y,&len,&p,&ab,&off); q[qi++]=(long)p; } } }
 long r=((Any)addr)(q[0],q[1],q[2],q[3],q[4],q[5],q[6],q[7],q[8],q[9],q[10],f[0],f[1],f[2],f[3]); if(freeit) free(freeit); napi_value out; napi_create_int64(e,wide?(int64_t)r:(int64_t)(int)r,&out); wide=0; return out; }
static napi_value long_(napi_env e, napi_callback_info i){ wide=1; return 0; }
static napi_value getsub(napi_env e, napi_callback_info info){ size_t n=3; napi_value a[3]; napi_get_cb_info(e,info,&n,a,0,0); int64_t t,o; napi_get_value_int64(e,a[0],&t); napi_get_value_int64(e,a[1],&o); napi_typedarray_type y; size_t len,off; void* p; napi_value ab; napi_get_typedarray_info(e,a[2],&y,&len,&p,&ab,&off); len*=(y<=2?1:y<=4?2:4);
 void* m=((void*(*)(unsigned,long,long,unsigned))gpa("glMapBufferRange"))(t,o,len,1); if(m) memcpy(p,m,len); ((unsigned char(*)(unsigned))gpa("glUnmapBuffer"))(t); return 0; }
static napi_value source(napi_env e, napi_callback_info info){ size_t n=2; napi_value a[2]; napi_get_cb_info(e,info,&n,a,0,0); int64_t s; napi_get_value_int64(e,a[0],&s); size_t m; napi_get_value_string_utf8(e,a[1],0,0,&m); char*t=malloc(m+1); napi_get_value_string_utf8(e,a[1],t,m+1,&m); const char* tt=t; int len=m; ((void(*)(unsigned,int,const char**,int*))gpa("glShaderSource"))(s,1,&tt,&len); free(t); return 0; }
NAPI_MODULE_INIT(){ napi_value f; const char* names[]={"open","fn","call","source","long_","getsub"}; napi_callback cbs[]={open_,fn,call,source,long_,getsub}; for(int i=0;i<6;i++){ napi_create_function(env,names[i],NAPI_AUTO_LENGTH,cbs[i],0,&f); napi_set_named_property(env,exports,names[i],f);} return exports; }
