import { LOCAL_DEMO_PHOTOS } from "./demoPhotos.generated";
export const DEMO_PHOTO_SOURCES: Record<string,string> = {
 interior:"https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1600&q=82",
 "interior-kitchen":"https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=82",
 advisory:"https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1600&q=82",
 dental:"https://images.unsplash.com/photo-1704455306251-b4634215d98f?auto=format&fit=crop&w=1400&q=82",
 cafe:"https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1400&q=82",
 academy:"https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1400&q=82",
 "flowers-hero":"https://images.unsplash.com/photo-1679755177681-21638a9de135?auto=format&fit=crop&w=1400&q=82",
 "flowers-morning":"https://images.unsplash.com/photo-1753187998498-bbb0bf866577?auto=format&fit=crop&w=900&q=82",
 "flowers-rose":"https://images.unsplash.com/photo-1681723382009-0c5fcac3c933?auto=format&fit=crop&w=900&q=82",
 "flowers-garden":"https://images.unsplash.com/photo-1711638286284-9dfad2377966?auto=format&fit=crop&w=900&q=82",
 "property-1":"https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=82"
};
export function demoPhoto(key:string):string {return LOCAL_DEMO_PHOTOS[key] || DEMO_PHOTO_SOURCES[key] || DEMO_PHOTO_SOURCES.interior;}
