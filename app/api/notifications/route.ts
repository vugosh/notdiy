import {NextResponse} from 'next/server';
import {authenticated,database,optionalResult} from '@/lib/marketplace-server';
import {deliverNotifications} from '@/lib/notifications';
export async function POST(req:Request){try{const user=await authenticated(req);const admin=optionalResult(await database().from('nd_admins').select('user_id').eq('user_id',user.id).maybeSingle());if(!admin)return NextResponse.json({error:'Administrator access required'},{status:403});return NextResponse.json(await deliverNotifications());}catch{return NextResponse.json({error:'Delivery retry failed'},{status:400});}}
