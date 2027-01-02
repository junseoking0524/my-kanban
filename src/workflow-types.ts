export type FlowNode={id:string;title:string;kind:'task'|'gate';status:'todo'|'doing'|'blocked'|'done';roleId:string;duration:number;unit:'minute'|'hour'|'day';note:string;blocker:string;x:number;y:number;task?:{id:string;boardId:string}};
export type FlowEdge={id:string;from:string;to:string;label:string};
export type FlowRegion={id:string;name:string;mode:'candidate'|'automated'|'group';nodeIds:string[];kind?:'group'|'summary';collapsed?:boolean};
export type FlowProject={id:string;name:string;description:string;archived:boolean;nodes:FlowNode[];edges:FlowEdge[];regions:FlowRegion[];roles:{id:string;name:string}[];revision?:string;dirty?:boolean;updatedAt:string;snapToGrid?:boolean};

