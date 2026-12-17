export type ClosureType = 'button' | 'zipper' | 'none';

export interface MasterModel {
  id: string;
  modelCode: string;
  modelName: string;
  category: string;
  samplePhotoUrl: string;
  closureType: ClosureType;
  titikKancing: number;
  sewingRateRp: number;
  cmtRateRp: number;
  cuttingRateRp?: number;
  lubangRatePerTitikRp: number;
  pasangRatePerTitikRp: number;
  sellingPriceEstimateRp: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WorkerType =
  | 'penjahit_internal'
  | 'cmt_maklon'
  | 'operator_kancing';

export interface Worker {
  id: string;
  workerCode: string;
  fullName: string;
  workerType: WorkerType;
  mandorGroup: string;
  phone: string;
  isActive: boolean;
  createdAt: string;
}
