"use client";
import {useEffect,useState} from "react";
import {deviceCopy,pushCopy} from "@/content/copy";
import type {Locale} from "@/content/levels";
import {apiPost,useApi} from "@/lib/client/api";

export function PushControl({locale}:{locale:Locale}) {
  const {data,error,reload}=useApi<{key:string|null;active:boolean}>("notifications/push");
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [supported,setSupported]=useState(false);
  const t=deviceCopy[locale];
  useEffect(()=>{
    setSupported(window.isSecureContext && "PushManager" in window && "Notification" in window && "serviceWorker" in navigator);
    window.addEventListener("fp-push",reload);
    return ()=>window.removeEventListener("fp-push",reload);
  },[reload]);
  if(!data && !error) return null;
  const denied=supported && Notification.permission==="denied";
  const toggle=async()=>{
    if(!data || busy)return;
    setBusy(true);
    setFeedback("");
    try {
      if(data.active){
        await apiPost("notifications/push",{disable:true});
        const registration=await navigator.serviceWorker?.getRegistration("/");
        await (await registration?.pushManager.getSubscription())?.unsubscribe();
      }else if(data.key){
        if(await Notification.requestPermission()!=="granted") throw new Error();
        await navigator.serviceWorker.register("/sw.js",{scope:"/"});
        const reg=await navigator.serviceWorker.ready;
        const old=await reg.pushManager.getSubscription();
        if(old)await old.unsubscribe();
        const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:data.key});
        try{await apiPost("notifications/push",sub.toJSON())}
        catch(e){await sub.unsubscribe();throw e}
      }
      setFeedback(t.saved);
    } catch {setFeedback(pushCopy[locale].error)}
    finally {setBusy(false);window.dispatchEvent(new Event("fp-push"))}
  };
  return <div className="text-sm">
    {data?.active || (supported && data?.key && !denied) ?
      <button type="button" className="link min-h-11 text-start" disabled={busy} onClick={toggle}>{data?.active?t.disable:t.enable}</button>
      : <p className="muted">{denied?t.denied:t.unavailable}</p>}
    <span role="status" className="block">{feedback}</span>
  </div>;
}
