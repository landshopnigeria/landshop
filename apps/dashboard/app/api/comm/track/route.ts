import {handleTrack} from '../../../../../../packages/shared/comm/track-handler';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export function POST(request:Request){return handleTrack(request,'dashboard')}
