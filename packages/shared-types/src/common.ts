export type Id = string;                   // UUID v4
export type Timestamp = number;            // Unix epoch ms
export type DateString = string;           // YYYY-MM-DD

// 防止 ID 误用的 brand types（编译期检查）
export type RecipeId      = Id & { __brand: 'Recipe' };
export type StepId        = Id & { __brand: 'Step' };
export type ResourceId    = Id & { __brand: 'Resource' };
export type DeviceId      = Id & { __brand: 'Device' };
export type IngredientId  = Id & { __brand: 'Ingredient' };
export type SessionId     = Id & { __brand: 'CookingSession' };
