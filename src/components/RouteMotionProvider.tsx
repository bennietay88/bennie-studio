import React from "react";
import { MotionConfig } from "motion/react";

/** Only routes that may use Motion components load this dependency. */
export default function RouteMotionProvider({children}:{children:React.ReactNode}){
 return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
