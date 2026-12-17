'use client';
/** TipTap editor for rich text blocks. Output is cleaned to the allowed nodes and marks before saving. */
import {useEditor,EditorContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {useEffect} from 'react';
import {cleanRichText,type RichDoc} from '../../../../../packages/shared/studio/richtext';
import {safeLink} from '../../../../../packages/shared/studio/safety';

export default function RichTextField({value,onChange}:{value:RichDoc;onChange:(d:RichDoc)=>void}){
 const editor=useEditor({
  immediatelyRender:false,
  extensions:[StarterKit.configure({heading:{levels:[2,3,4]},codeBlock:false,link:{openOnClick:false,autolink:true,protocols:['https','mailto','tel'],isAllowedUri:(url:string)=>safeLink(url)}})],
  content:value as unknown as Record<string,unknown>,
  editorProps:{attributes:{class:'vs-rich-editor','aria-label':'Rich text content'}},
  onUpdate:({editor})=>onChange(cleanRichText(editor.getJSON() as unknown as RichDoc)),
 });
 useEffect(()=>{if(editor&&JSON.stringify(cleanRichText(editor.getJSON() as unknown as RichDoc))!==JSON.stringify(value))editor.commands.setContent(value as unknown as Record<string,unknown>,{emitUpdate:false})},[value,editor]);
 if(!editor)return <div className="vs-rich-editor">Loading editor…</div>;
 const b=(label:string,active:boolean,run:()=>void,title?:string)=><button type="button" className={active?'on':''} aria-pressed={active} title={title||label} onMouseDown={e=>{e.preventDefault();run()}}>{label}</button>;
 return <div className="vs-rich">
  <div className="vs-rich-bar" role="toolbar" aria-label="Text formatting">
   {b('B',editor.isActive('bold'),()=>editor.chain().focus().toggleBold().run(),'Bold')}
   {b('I',editor.isActive('italic'),()=>editor.chain().focus().toggleItalic().run(),'Italic')}
   {b('U',editor.isActive('underline'),()=>editor.chain().focus().toggleUnderline().run(),'Underline')}
   {b('H2',editor.isActive('heading',{level:2}),()=>editor.chain().focus().toggleHeading({level:2}).run())}
   {b('H3',editor.isActive('heading',{level:3}),()=>editor.chain().focus().toggleHeading({level:3}).run())}
   {b('• List',editor.isActive('bulletList'),()=>editor.chain().focus().toggleBulletList().run())}
   {b('1. List',editor.isActive('orderedList'),()=>editor.chain().focus().toggleOrderedList().run())}
   {b('Quote',editor.isActive('blockquote'),()=>editor.chain().focus().toggleBlockquote().run())}
   {b('Link',editor.isActive('link'),()=>{const prev=editor.getAttributes('link').href||'';const url=window.prompt('Link address (a site path like /contact, or https://…). Leave empty to remove.',prev);if(url===null)return;if(!url){editor.chain().focus().unsetLink().run();return}if(!safeLink(url)){window.alert('Use a site path like /contact, or an https, mailto or tel link.');return}editor.chain().focus().extendMarkRange('link').setLink({href:url}).run()})}
  </div>
  <EditorContent editor={editor}/>
 </div>;
}
