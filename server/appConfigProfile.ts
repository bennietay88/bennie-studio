/**
 * Vercel's actual environment is authoritative. A preview deployment cannot
 * become production by setting APP_CONFIG_PROFILE. On another host, explicit
 * production opt-in and NODE_ENV=production are both required.
 * Only used for the configuration subsystem, not for general host detection.
 */
export function appConfigProfile(env:NodeJS.ProcessEnv=process.env):"production"|"preview"|"development"{
 if(env.E2E_TEST==="true")return "development";
 if(env.VERCEL_ENV==="production")return "production";
 if(env.VERCEL_ENV==="preview")return "preview";
 if(env.VERCEL_ENV||env.VERCEL)return "development";
 return env.NODE_ENV==="production"&&env.APP_CONFIG_PROFILE==="production"?"production":"development";
}
export function isProductionConfigProfile(env:NodeJS.ProcessEnv=process.env){
 return appConfigProfile(env)==="production";
}
