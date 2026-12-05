using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using Sts2Emulator.Core;
using Sts2Emulator.Core.Run;
var type=Assembly.Load("KGame.Rebuild").GetType("Session",true)!;
var options=new JsonSerializerOptions(JsonSerializerDefaults.Web){IncludeFields=true,Converters={new JsonStringEnumConverter()}};
foreach(var character in new[]{"ironclad","silent"}) {
    using var profile=RunProfile.Use(new(character=="silent",0,6));
    var session=Activator.CreateInstance(type,character,"S3COMPAT",WuxiaRules.Version)!;
    ((RunEngine)type.GetProperty("Engine")!.GetValue(session)!).Reset("S3COMPAT");
    var view=JsonSerializer.SerializeToElement(type.GetMethod("View")!.Invoke(session,null),options);
    type.GetMethod("Apply")!.Invoke(session,[view.GetProperty("actions")[0].GetInt32(),-1]);
    var after=JsonSerializer.SerializeToElement(type.GetMethod("View")!.Invoke(session,null),options);
    if(after.GetProperty("revision").GetInt32()!=1)throw new Exception("Legacy fixture facade failed");
}
Console.WriteLine("{\"passed\":true,\"checks\":2,\"scope\":\"Retained KGame.Rebuild.Session reflection facade and inherited API\"}");
