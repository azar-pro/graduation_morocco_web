"use client";
import {useEffect,useState} from "react";
import {collection,getDocs,query,where} from "firebase/firestore";
import {DateTime} from "luxon";
import {db} from "@/lib/firebase";

const zone="Africa/Casablanca";
type Entry={id:string;name:string;start:number;end:number;qty:number;group:boolean;returned:boolean};
export default function RentalCalendar(){
  const [day,setDay]=useState(()=>DateTime.now().setZone(zone).toFormat("yyyy-MM-dd"));
  const [result,setResult]=useState<{day:string;rows:Entry[];error?:boolean}>();
  useEffect(()=>{
    if(!day)return;
    let live=true;
    const start=DateTime.fromISO(day,{zone}).startOf("day");
    const end=start.plus({days:1});
    Promise.all(["orders","group_orders"].map(async (name,index)=>{
      const docs=await getDocs(query(collection(db,name),
        where("scheduledAt",">=",start.minus({hours:24}).toJSDate()),where("scheduledAt","<",end.toJSDate())));
      return docs.docs.flatMap(doc=>{
        const d=doc.data();
        if(d.orderType!=="كراء"||d.status==="cancelled")return [];
        const from=d.scheduledAt.toMillis();
        const until=d.returnAt?.toMillis()??from+86400000;
        return until<=start.toMillis()?[]:[{id:doc.id,name:String(d.catalogProductNameAr??d.productType),
          start:from,end:until,qty:Number(d.quantity??1),group:index===1,returned:d.rentalReturnStatus==="returned"}];
      });
    })).then(rows=>{if(live)setResult({day,rows:rows.flat().sort((a,b)=>a.start-b.start)});})
      .catch(()=>{if(live)setResult({day,rows:[],error:true});});
    return ()=>{live=false;};
  },[day]);
  const format=(value:number)=>DateTime.fromMillis(value,{zone}).toFormat("dd/MM HH:mm");
  return <section id="rentals" className="adminSection">
    <h2>تقويم الكراء</h2>
    <label>يوم الحجز بتوقيت المغرب <input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
    {day && (result?.day!==day?<p>جارٍ التحميل…</p>:result.error?<p role="alert">تعذر تحميل الحجوزات.</p>:
      result.rows.length===0?<p>لا توجد حجوزات مسجلة لهذا اليوم.</p>:
      result.rows.map(row=><p key={row.id}>
        <a className="adminOrderLink" href={`/admin/${row.group?"group-orders":"orders"}/${encodeURIComponent(row.id)}`}>{row.id}</a>
        {" · "}{row.name} × {row.qty} · <bdi dir="ltr">{format(row.start)} → {format(row.end)}</bdi>
        {" · "}{row.returned?"أُرجعت":row.end<DateTime.now().toMillis()?"تأخّر الإرجاع":"بانتظار الإرجاع"}
      </p>))}
  </section>;
}
