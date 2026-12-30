"use client";
import {useEffect,useRef,useState} from "react";
import {chatCopy, transcriptCopy} from "@/content/copy";
import type {Locale} from "@/content/levels";

export function VoicePlayer({src,text,locale,preview=false}:{src:string;text:string;locale:Locale;preview?:boolean}){
  const caption=useRef<HTMLTrackElement>(null);
  const [trackUrl,setTrackUrl]=useState("");
  useEffect(()=>{
    const body=text.trim();
    if(!body || body===chatCopy.fa.voice || body===chatCopy.en.voice){
      setTrackUrl("");
      return;
    }
    const escaped=body.replaceAll("&","&amp;").replaceAll("<","&lt;").replace(/\r?\n\s*\n/g,"\n");
    const content="WEBVTT\n\n00:00:00.000 --> 24:00:00.000\n"+escaped+"\n";
    const url=URL.createObjectURL(new Blob([content],{type:"text/vtt"}));
    setTrackUrl(url);
    return ()=>URL.revokeObjectURL(url);
  },[text]);
  useEffect(()=>{
    if(caption.current && trackUrl)caption.current.track.mode="hidden";
  },[trackUrl]);
  return <audio controls preload="none" className="mt-2 max-w-full" src={src} aria-label={preview?chatCopy[locale].preview:chatCopy[locale].voice}>
    <track key={trackUrl} src={trackUrl || undefined} ref={caption} kind="captions" label={transcriptCopy[locale].label} srcLang={/[\u0600-\u06ff]/.test(text)?"fa":"en"}/>
  </audio>;
}

export function VoiceDraft({locale,file,text,change,disabled,onBusy}:{
  locale:Locale;text:string;file:File|null;change:(file:File|null)=>void;disabled:boolean;onBusy:(busy:boolean)=>void;
}){
  const copy=chatCopy[locale];
  const [preview,setPreview]=useState("");
  const [failed,setFailed]=useState(false);
  const [phase,setPhase]=useState<"idle"|"waiting"|"recording">("idle");
  const recorder=useRef<MediaRecorder|null>(null);
  const timer=useRef<number|undefined>(undefined);
  const mounted=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{
      mounted.current=false;
      window.clearTimeout(timer.current);
      const mic=recorder.current;
      if(mic){
        mic.onstop=null;
        mic.stream.getTracks().forEach(track=>{track.stop()});
      }
      onBusy(false);
    };
  },[onBusy]);
  useEffect(()=>{
    if(!file?.type.startsWith("audio/")){setPreview("");return}
    const url=URL.createObjectURL(file);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  const stop=()=>{
    if(recorder.current?.state==="recording")recorder.current.stop();
  };
  const start=async()=>{
    setFailed(false);
    setPhase("waiting");
    onBusy(true);
    let stream:MediaStream|undefined;
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){stream.getTracks().forEach(track=>{track.stop()});return}
      const mic=new MediaRecorder(stream);
      recorder.current=mic;
      const parts:Blob[]=[];
      mic.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      mic.onerror=()=>{setFailed(true);stop()};
      mic.onstop=()=>{
        window.clearTimeout(timer.current);
        mic.stream.getTracks().forEach(track=>{track.stop()});
        if(!mounted.current)return;
        const type=mic.mimeType.split(";")[0];
        if(parts.length)change(new File(parts,"voice."+ (type==="audio/mp4"?"m4a":type.split("/")[1]),{type}));
        else setFailed(true);
        setPhase("idle");
        onBusy(false);
      };
      mic.start();
      setPhase("recording");
      timer.current=window.setTimeout(stop,90000);
    } catch {
      stream?.getTracks().forEach(track=>{track.stop()});
      if(mounted.current){setFailed(true);setPhase("idle");onBusy(false)}
    }
  };
  return <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
    {file ? <>
      {preview && <><VoicePlayer key={preview} src={preview} text={text} locale={locale} preview/><p className="muted">{transcriptCopy[locale].hint}</p></>}
      <button type="button" className="link min-h-11" disabled={disabled} onClick={()=>change(null)}>{copy.remove}</button>
    </> : <button type="button" className="btn btn-sm btn-outline min-h-11" disabled={disabled || phase==="waiting"} aria-pressed={phase==="recording"} onClick={phase==="recording"?stop:start}>
      {phase==="recording"?copy.stop:copy.record}
    </button>}
    {failed && <p role="alert">{copy.error}</p>}
  </div>;
}
