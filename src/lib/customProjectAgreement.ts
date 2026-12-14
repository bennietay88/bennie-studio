import { paymentQuote, packages, type PackageId, type PaymentPlan } from "./customWebsitePackages.js";

export const CUSTOM_PROJECT_AGREEMENT_VERSION = "myr-project-v1";
export type CustomProjectAgreement = {
  version: typeof CUSTOM_PROJECT_AGREEMENT_VERSION;
  currency: "MYR";
  packageId: PackageId;
  paymentPlan: PaymentPlan;
  baseAmount: number;
  initialPaymentAmount: number;
  discountAmount: number;
  totalPayable: number;
  balanceDue: number;
};

export function createCustomProjectAgreement(packageId: unknown, paymentPlan: unknown): CustomProjectAgreement | null {
  if(packageId !== "landing" && packageId !== "corporate" && packageId !== "ecommerce") return null;
  if(paymentPlan !== "full" && paymentPlan !== "deposit") return null;
  return {version:CUSTOM_PROJECT_AGREEMENT_VERSION,currency:"MYR",packageId,paymentPlan,...paymentQuote(packageId,paymentPlan)};
}

export function parseCustomProjectAgreement(value: unknown): CustomProjectAgreement | null {
  if(!value || typeof value !== "object" || Array.isArray(value)) return null;
  const a=value as CustomProjectAgreement;
  if(a.version!==CUSTOM_PROJECT_AGREEMENT_VERSION || a.currency!=="MYR" || !createCustomProjectAgreement(a.packageId,a.paymentPlan)) return null;
  const amounts=[a.baseAmount,a.initialPaymentAmount,a.discountAmount,a.totalPayable,a.balanceDue];
  if(!amounts.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000))return null;
  if(a.baseAmount<=0 || a.initialPaymentAmount<=0 || a.totalPayable!==a.baseAmount-a.discountAmount || a.initialPaymentAmount+a.balanceDue!==a.totalPayable)return null;
  if(a.paymentPlan==="full" ? a.balanceDue!==0 : a.discountAmount!==0 || a.balanceDue<=0 || a.initialPaymentAmount!==Math.round(a.baseAmount/2))return null;
  return {version:a.version,currency:a.currency,packageId:a.packageId,paymentPlan:a.paymentPlan,baseAmount:a.baseAmount,initialPaymentAmount:a.initialPaymentAmount,discountAmount:a.discountAmount,totalPayable:a.totalPayable,balanceDue:a.balanceDue};
}

export function customAgreementSignatureFields(value:unknown) {
  const a=parseCustomProjectAgreement(value);
  return a ? [a.version,a.currency,a.packageId,a.paymentPlan,a.baseAmount,a.initialPaymentAmount,a.discountAmount,a.totalPayable,a.balanceDue] : null;
}

/** Draft validation checks the current catalogue; accepted agreements retain their signed historical amounts. */
export function customProjectAgreementForProposal(row:any, requireCurrentCatalogue=false): CustomProjectAgreement | null {
  const a=parseCustomProjectAgreement(row.config?.customProjectAgreement);
  if(!a || row.config?.pilotId!=="custom-wordpress" || row.config?.market!=="MY" || row.config?.currency!=="MYR" || row.config?.billing!=="one_time" || row.config?.commitmentMonths!==0 || !row.lead_id || row.business_id || Number(row.value)!==0 || Number(row.amount??0)!==0 || Number(row.setup_fee)!==a.totalPayable/100 || !String(row.config.scopeNotes||"").trim())return null;
  if(requireCurrentCatalogue){
    const expected=createCustomProjectAgreement(a.packageId,a.paymentPlan);
    if(JSON.stringify(customAgreementSignatureFields(a))!==JSON.stringify(customAgreementSignatureFields(expected)) || row.package_name!==packages[a.packageId].name)return null;
  }
  return a;
}

export type CustomPaymentStage = "initial" | "balance";
/** Only authorize a balance against a recorded, verified initial payment and customer-approved delivery. */
export function customProjectStageAmount(a:CustomProjectAgreement, stage:CustomPaymentStage, state:{initialVerified:boolean;customerApproved:boolean;balanceVerified:boolean}):number|null {
  if(stage==="initial")return state.initialVerified || state.balanceVerified ? null : a.initialPaymentAmount;
  return a.balanceDue>0 && state.initialVerified && state.customerApproved && !state.balanceVerified ? a.balanceDue : null;
}
