import client from '../../../api/client'

export type ExpenseCategory =
  | 'SUPPLIES' | 'UTILITIES' | 'SALARIES' | 'RENT' | 'MAINTENANCE'
  | 'TRANSPORT' | 'CLEANING' | 'TAXES' | 'INSURANCE' | 'PACKAGING' | 'OTHER'

export type ExpenseStatus = 'REGISTERED' | 'RECONCILED'

/**
 * Nombre de cada categoría en español.
 *
 * Vive junto al tipo y no dentro de una pantalla porque lo usan la de
 * escritorio y la móvil: tenerlo duplicado hace que un día una diga
 * «Servicios básicos» y la otra «Servicios».
 */
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  SUPPLIES:    'Insumos',
  UTILITIES:   'Servicios básicos',
  SALARIES:    'Sueldos',
  RENT:        'Alquiler',
  MAINTENANCE: 'Mantenimiento',
  TRANSPORT:   'Transporte',
  CLEANING:    'Limpieza',
  TAXES:       'Impuestos',
  INSURANCE:   'Seguros',
  PACKAGING:   'Embalaje',
  OTHER:       'Otros',
}

export interface ExpenseDto {
  id: string
  category: ExpenseCategory
  amount: number
  expenseDate: string
  description: string
  status: ExpenseStatus
  financialAccountId: string
  financialAccountName: string
  createdAt: string
  updatedAt: string
}

export interface ExpenseRequestDto {
  category: ExpenseCategory
  amount: number
  expenseDate: string
  description: string
  financialAccountId: string
}

export const expensesApi = {
  listAll: async (): Promise<ExpenseDto[]> => {
    const { data } = await client.get('/expenses')
    return data
  },
  create: async (req: ExpenseRequestDto): Promise<ExpenseDto> => {
    const { data } = await client.post('/expenses', req)
    return data
  },
  update: async (id: string, req: ExpenseRequestDto): Promise<ExpenseDto> => {
    const { data } = await client.put(`/expenses/${id}`, req)
    return data
  },
  delete: async (id: string): Promise<void> => {
    await client.delete(`/expenses/${id}`)
  },
}
