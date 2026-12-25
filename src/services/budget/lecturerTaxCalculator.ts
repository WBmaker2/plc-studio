/**
 * 대한민국 외부강사 수당 기타소득 원천징수(8.8%) 자동 계산기
 * - 필요경비율: 60% (기타소득금액 = 총 지급액 × 40%)
 * - 과세최저한: 건별 기타소득금액 50,000원 이하 (= 총 강사료 125,000원 이하) 원천징수 면제
 * - 원천징수세율: 소득세 20% × 40% = 총액의 8% / 지방소득세 = 소득세의 10% (총액의 0.8%)
 * - 국세징수법 원단위 절사(10원 미만 절사) 적용
 *
 * ※ 학교 행정실 최종 확인을 돕기 위한 참고 검산용 계산기입니다.
 */
export interface LecturerTaxBreakdown {
  grossAmount: number;
  necessaryExpense: number;
  taxableIncome: number;
  isTaxExempt: boolean;
  incomeTax: number;
  localIncomeTax: number;
  totalTaxWithheld: number;
  netPayment: number;
}

function floorToTenWon(value: number): number {
  return Math.floor(Math.max(0, value) / 10) * 10;
}

export function calculateLecturerTax(grossAmountInput: number): LecturerTaxBreakdown {
  const grossAmount = Math.max(0, Math.trunc(Number.isFinite(grossAmountInput) ? grossAmountInput : 0));
  const necessaryExpense = Math.floor(grossAmount * 0.6);
  const taxableIncome = grossAmount - necessaryExpense;

  // 기타소득금액 50,000원 이하 (총 지급액 125,000원 이하) 과세최저한 비과세
  const isTaxExempt = grossAmount <= 125_000;

  if (isTaxExempt) {
    return {
      grossAmount,
      necessaryExpense,
      taxableIncome,
      isTaxExempt: true,
      incomeTax: 0,
      localIncomeTax: 0,
      totalTaxWithheld: 0,
      netPayment: grossAmount,
    };
  }

  const incomeTax = floorToTenWon(taxableIncome * 0.2); // 총액의 8%
  const localIncomeTax = floorToTenWon(incomeTax * 0.1); // 소득세의 10% (총액의 0.8%)
  const totalTaxWithheld = incomeTax + localIncomeTax;
  const netPayment = Math.max(0, grossAmount - totalTaxWithheld);

  return {
    grossAmount,
    necessaryExpense,
    taxableIncome,
    isTaxExempt: false,
    incomeTax,
    localIncomeTax,
    totalTaxWithheld,
    netPayment,
  };
}
