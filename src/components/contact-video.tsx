"use client";
import { Video } from "lucide-react";
import {teamsVideo} from "@/lib/contact-actions";
export function ContactVideo({email}:{email?:string}){
 const url=teamsVideo(email);
 if(!url)return null;
 return <details className="max-w-72">
   <summary className="btn cursor-pointer"><Video size={15}/> Video call</summary>
   <div className="p-3 space-y-2 text-sm break-words">
    <p>Open Microsoft Teams to call {email}. Teams will receive this address.</p>
    <a className="btn btn-primary" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Continue to Teams ↗</a>
   </div>
 </details>
}
