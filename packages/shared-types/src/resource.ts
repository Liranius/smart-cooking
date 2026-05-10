import type { DeviceId, ResourceId, Timestamp } from "./common.js";

export type ResourceType =
  | 'stove'         // 灶头
  | 'oven'          // 烤箱
  | 'steamer'       // 蒸箱
  | 'microwave'     // 微波炉
  | 'airFryer'      // 空气炸锅
  | 'riceCooker'    // 电饭煲
  | 'pot'           // 锅
  | 'pan'           // 平底锅 / 炒锅
  | 'bowl'          // 碗
  | 'plate'         // 碟
  | 'cuttingBoard'  // 砧板
  | 'knife'         // 刀
  | 'cook'          // 人 (虚拟资源, 用于 needsAttention 互斥)
  | 'other';

export interface Device {
  id: DeviceId;
  name: string;            // "美的微烤一体机"
  exclusive: boolean;      // 同一时刻只能启用一种功能
  createdAt: Timestamp;
}

export interface Resource {
  id: ResourceId;
  name: string;            // "燃气灶左灶" / "微波加热"
  type: ResourceType;
  amount: number;          // 最大可用数量, ≥1
  deviceId?: DeviceId;     // 单用途留空
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
