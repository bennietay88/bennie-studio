export type WordPressBuilderMode="gutenberg"|"elementor_pro";
export type WordPressArtifact={siteUrl:string;themeSlug:string;sha256:string;builderMode?:WordPressBuilderMode;pageCount?:number};
export const MAX_WORDPRESS_THEME_BYTES=2*1024*1024;
export function parseWordPressArtifact(value:any):WordPressArtifact|null{
 if(!value||typeof value.siteUrl!=="string"||typeof value.themeSlug!=="string"||typeof value.sha256!=="string")return null;
 if(!/^sitefoundry-[a-z0-9_-]{1,70}$/.test(value.themeSlug)||! /^[a-f0-9]{64}$/.test(value.sha256))return null;
 const builderMode=value.builderMode===undefined?"gutenberg":value.builderMode;
 if(builderMode!=="gutenberg"&&builderMode!=="elementor_pro")return null;
 const pageCount=value.pageCount;
 if(pageCount!==undefined&&(!Number.isInteger(pageCount)||pageCount<2||pageCount>12))return null;
 try{const u=new URL(value.siteUrl);
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||u.pathname!=="/"||!u.hostname.includes(".")||u.hostname.endsWith("."))return null;
  return {siteUrl:u.origin,themeSlug:value.themeSlug,sha256:value.sha256,builderMode,...(pageCount===undefined?{}:{pageCount})};
 }catch{return null;}
}
