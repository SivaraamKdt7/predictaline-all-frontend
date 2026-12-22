export type ModelMeasurement={key:string;name:string;sensorType:string;dataType:'number'|'string';unit:string};
export type ModelProperty={key:string;name:string;dataType:'number'|'string'|'boolean'};
export type AssetModel={id:string;name:string;version:number;measurements:ModelMeasurement[];properties:ModelProperty[];createdAt:string};
export type AssetModelSummary={id:string;name:string;version:number;measurementCount:number;propertyCount:number;createdAt:string};
export type ModelDraft=Pick<AssetModel,'name'|'measurements'|'properties'>;
export type SensorType={type:string;defaultDataType:'number'|'string';defaultUnit:string};
export type ConfigurationErrorBody={code:string;message:string;details?:Record<string,unknown>};

