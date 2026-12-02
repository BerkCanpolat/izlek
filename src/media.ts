import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import type { ImageSource } from 'expo-image';
import { addMedia, removeMedia } from './db';
import { newId, type Media } from './model';

export type Picked = { uri:string; name:string; mime:string; size:number };
export const mediaFolder=new Directory(Paths.document,'izlek-media');

function ensureFolder() {
  mediaFolder.create({idempotent:true,intermediates:true});
}

export function mediaSource(media:Media) {
  return new File(mediaFolder,media.file).uri;
}

export function demoCover(projectId:string):ImageSource|number|undefined {
  if(!__DEV__)return undefined;
  if(projectId==='movie')return require('../assets/demo/movie-cover.png');
  if(projectId==='notes')return require('../assets/demo/notes-list.png');
  if(projectId==='film')return require('../assets/demo/film-cover.png');
}

export function demoGallery(projectId:string) {
  if(!__DEV__)return [];
  if(projectId==='notes')return [
    {source:require('../assets/demo/notes-list.png') as number,name:'Not defteri'},
    {source:require('../assets/demo/notes-detail.png') as number,name:'Not detayı'},
  ];
  return [];
}

export async function selectAttachments():Promise<Picked[]> {
  const result=await DocumentPicker.getDocumentAsync({copyToCacheDirectory:true,multiple:true});
  if(result.canceled)return [];
  return result.assets.map(a=>({uri:a.uri,name:a.name,mime:a.mimeType??'application/octet-stream',size:a.size??0}));
}

export async function selectImages(multiple=true):Promise<Picked[]> {
  const result=await ImagePicker.launchImageLibraryAsync({
    mediaTypes:['images'], allowsMultipleSelection:multiple, quality:1,
  });
  if(result.canceled)return [];
  return result.assets.map(a=>({uri:a.uri,name:a.fileName??'Görsel.jpg',mime:a.mimeType??'image/jpeg',size:a.fileSize??0}));
}

export function removeLocalFile(path:string) {
  try { const file=new File(mediaFolder,path); if(file.exists) file.delete(); } catch { /* An old file may already have been removed. */ }
}

export async function storeMedia(
  source:Picked,projectId:string,kind:Media['kind'],taskId:string|null=null,previous?:Media,
) {
  ensureFolder();
  const id=newId();
  const extension=(source.name.split('.').pop()??'').toLowerCase();
  const name=id+(/^[a-z0-9]{1,8}$/.test(extension)?'.'+extension:'');
  const target=new File(mediaFolder,name);
  new File(source.uri).copy(target);
  try {
    await addMedia({id,projectId,taskId,kind,name:source.name,file:name,mime:source.mime,
      size:target.size,addedAt:Date.now()});
  } catch (error) {
    removeLocalFile(name);
    throw error;
  }
  if(previous)removeLocalFile(previous.file);
}

export async function deleteMedia(file:Media) {
  await removeMedia(file.id);
  removeLocalFile(file.file);
}

export async function openAttachment(file:Media) {
  const available=await Sharing.isAvailableAsync();
  if(!available)throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(mediaSource(file),{mimeType:file.mime,dialogTitle:file.name});
}
