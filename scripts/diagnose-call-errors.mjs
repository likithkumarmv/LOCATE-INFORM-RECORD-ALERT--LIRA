const env=process.env;
const auth="Basic "+Buffer.from(env.LIRA_TWILIO_ACCOUNT_SID+":"+env.LIRA_TWILIO_AUTH_TOKEN).toString("base64");
for(const resource of ["Notifications.json?PageSize=8","Calls.json?PageSize=1"]){
 const response=await fetch("https://api.twilio.com/2010-04-01/Accounts/"+env.LIRA_TWILIO_ACCOUNT_SID+"/"+resource,{headers:{authorization:auth},signal:AbortSignal.timeout(15000)});
 const body=await response.json();
 console.log(JSON.stringify({resource:resource.split("?")[0],status:response.status,code:body.code,
 errors:(body.notifications??[]).map(item=>({code:item.error_code,message:String(item.message_text??"").replace(/\+?\d{8,15}/g,"[number]").replace(/(?:AC|CA)[a-f0-9]{32}/gi,"[id]")})),
 calls:(body.calls??[]).map(item=>({status:item.status,duration:item.duration}))}));
}
