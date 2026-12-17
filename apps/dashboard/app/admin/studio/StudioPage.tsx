'use client';
import {useMemo} from 'react';
import Studio from './Studio';
import {supabaseBackend} from './backend';
import WebsiteEditor from '../content/WebsiteEditor';
export default function StudioPage(){
 const backend=useMemo(()=>supabaseBackend(),[]);
 return <Studio backend={backend} restyle={<WebsiteEditor/>}/>;
}
