import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  cashBanksApi,
  type FinancialAccountDto,
  type FinancialMovementDto,
  type FinancialAccountType,
} from './api/cashBanksApi'
import {
  Card, CardHeader, KpiCard, GhostBtn, PrimaryBtn, Select, PaginationFooter,
  tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
import { formatCOP } from '../../shared/currency'
import { toast } from '../../shared/toast'

// ── Types ────────────────────────────────────────────────────────────────────

const ACCOUNT_TYPES: { value: FinancialAccountType; label: string }[] = [
  { value: 'CASH',           label: 'Caja' },
  { value: 'BANK',           label: 'Banco' },
  { value: 'DIGITAL_WALLET', label: 'Billetera digital' },
]

const TYPE_LABEL: Record<FinancialAccountType, string> = {
  CASH:           'Caja',
  BANK:           'Banco',
  DIGITAL_WALLET: 'Billetera digital',
}

const TYPE_COLOR: Record<FinancialAccountType, { bg: string; color: string }> = {
  CASH:           { bg: 'color-mix(in srgb, var(--pos) 15%, transparent)',    color: 'var(--pos)' },
  BANK:           { bg: 'color-mix(in srgb, var(--accent) 15%, transparent)', color: 'var(--accent)' },
  DIGITAL_WALLET: { bg: 'color-mix(in srgb, var(--warn) 15%, transparent)',   color: 'var(--warn)' },
}

// ── Styles ───────────────────────────────────────────────────────────────────

const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
}
const modal: React.CSSProperties = {
  background: 'var(--surface)', borderRadius: 16, boxShadow: '0 24px 64px rgba(0,0,0,0.22)',
  width: '92vw', maxWidth: 560, maxHeight: '88vh', overflow: 'hidden',
  display: 'flex', flexDirection: 'column',
}
const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 11px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--surface-2)',
  color: 'var(--text)', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' as const,
}
const fieldLabel = (text: string) => (
  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 5, textTransform: 'uppercase' as const, letterSpacing: 0.4 }}>
    {text}
  </div>
)

// ── Account form modal (create & edit) ────────────────────────────────────────

function AccountFormModal({ account, onClose }: { account: FinancialAccountDto | null; onClose: () => void }) {
  const qc = useQueryClient()
  const isEdit = account !== null
  const [name, setName]              = useState(account?.name ?? '')
  const [type, setType]              = useState<FinancialAccountType>(account?.accountType ?? 'CASH')
  const [initialBalance, setInitial] = useState(account == null ? '' : String(account.initialBalance))
  const [notes, setNotes]            = useState(account?.notes ?? '')

  const mutation = useMutation({
    mutationFn: () => {
      const req = {
        name: name.trim(),
        accountType: type,
        initialBalance: initialBalance ? parseFloat(initialBalance) : 0,
        notes: notes.trim() || undefined,
      }
      return isEdit ? cashBanksApi.update(account.id, req) : cashBanksApi.create(req)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financial-accounts'] })
      toast(isEdit ? 'Cuenta actualizada' : 'Cuenta creada correctamente', 'success')
      onClose()
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? 'Error al guardar la cuenta'
      toast(msg, 'error')
    },
  })

  const canSave = name.trim().length > 0 && !mutation.isPending

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
            {isEdit ? 'Editar cuenta' : 'Nueva cuenta financiera'}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--muted)', lineHeight: 1 }}>×</button>
        </div>

        <div style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            {fieldLabel('Nombre *')}
            <input type="text" value={name} onChange={e => setName(e.target.value)}
              placeholder="Ej: Bancolombia, Caja principal…" style={inputStyle} autoFocus />
          </div>

          <div>
            {fieldLabel('Tipo *')}
            <Select
              style={{ width: '100%' }}
              value={type}
              onChange={v => setType(v as FinancialAccountType)}
              options={ACCOUNT_TYPES}
            />
          </div>

          {!isEdit && (
            <div>
              {fieldLabel('Saldo inicial')}
              <input type="number" min={0} step={0.01} value={initialBalance}
                onChange={e => setInitial(e.target.value)}
                placeholder="0" style={inputStyle} />
            </div>
          )}

          <div>
            {fieldLabel('Observación (opcional)')}
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              placeholder="Notas adicionales…" style={{ ...inputStyle, resize: 'vertical' }} />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '14px 22px', borderTop: '1px solid var(--border)' }}>
          <GhostBtn onClick={onClose} disabled={mutation.isPending}>Cancelar</GhostBtn>
          <PrimaryBtn onClick={() => mutation.mutate()} disabled={!canSave}>
            {mutation.isPending ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear cuenta'}
          </PrimaryBtn>
        </div>
      </div>
    </div>
  )
}

// ── Delete confirmation modal ─────────────────────────────────────────────────

function DeleteAccountModal({ account, onClose }: { account: FinancialAccountDto; onClose: () => void }) {
  const qc = useQueryClient()

  const mutation = useMutation({
    mutationFn: () => cashBanksApi.delete(account.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financial-accounts'] })
      toast('Cuenta eliminada', 'info')
      onClose()
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        ?? 'Error al eliminar la cuenta'
      toast(msg, 'error')
    },
  })

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...modal, maxWidth: 420 }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neg)' }}>Eliminar cuenta</div>
        </div>
        <div style={{ padding: '20px 22px' }}>
          <p style={{ fontSize: 13.5, color: 'var(--text-2)', margin: 0, lineHeight: 1.6 }}>
            ¿Estás seguro de que deseas eliminar la cuenta{' '}
            <strong style={{ color: 'var(--text)' }}>{account.name}</strong>?
          </p>
          <p style={{ fontSize: 12.5, color: 'var(--muted)', margin: '10px 0 0', lineHeight: 1.5 }}>
            Los movimientos históricos quedarán guardados para referencia contable.
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '14px 22px', borderTop: '1px solid var(--border)' }}>
          <GhostBtn onClick={onClose} disabled={mutation.isPending}>Cancelar</GhostBtn>
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            style={{
              padding: '8px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: 'var(--neg)', color: '#fff', fontSize: 13, fontWeight: 600,
              fontFamily: 'inherit', opacity: mutation.isPending ? 0.6 : 1,
            }}
          >
            {mutation.isPending ? 'Eliminando…' : 'Eliminar cuenta'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Movements drawer ──────────────────────────────────────────────────────────

function MovementsModal({ account, onClose }: { account: FinancialAccountDto; onClose: () => void }) {
  const { data: movements = [], isLoading } = useQuery<FinancialMovementDto[]>({
    queryKey: ['movements', account.id],
    queryFn: () => cashBanksApi.getMovements(account.id),
  })
  const [movType, setMovType] = useState<'all' | 'INCOME' | 'EXPENSE'>('all')
  const [movSearch, setMovSearch] = useState('')
  const [movPage, setMovPage] = useState(0)
  const MOV_PAGE_SIZE = 10

  const mq = movSearch.trim().toLowerCase()
  const filteredMovs = movements.filter(m =>
    (movType === 'all' || m.movementType === movType) &&
    (!mq || m.concept.toLowerCase().includes(mq) || (m.relatedDocument ?? '').toLowerCase().includes(mq)))
  const pagedMovs = filteredMovs.slice(movPage * MOV_PAGE_SIZE, (movPage + 1) * MOV_PAGE_SIZE)

  const typeColors = TYPE_COLOR[account.accountType]

  return (
    <div style={overlay} onClick={onClose}>
      <div style={{ ...modal, maxWidth: 700 }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span style={{ background: typeColors.bg, color: typeColors.color, fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 100 }}>
                {TYPE_LABEL[account.accountType]}
              </span>
              <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{account.name}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>
              {[
                { label: 'Saldo inicial',  value: formatCOP(account.initialBalance), color: 'var(--text-2)' },
                { label: 'Saldo actual',   value: formatCOP(account.currentBalance), color: account.currentBalance >= 0 ? 'var(--pos)' : 'var(--neg)' },
              ].map(({ label, value, color }) => (
                <div key={label}>
                  <div style={{ fontSize: 10, color: 'var(--faint)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color }}>{value}</div>
                </div>
              ))}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--muted)', lineHeight: 1 }}>×</button>
        </div>

        {/* Filtros */}
        <div style={{ display: 'flex', gap: 8, padding: '10px 22px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
          <input
            value={movSearch}
            onChange={e => { setMovSearch(e.target.value); setMovPage(0) }}
            placeholder="Buscar por concepto o documento…"
            style={{
              width: 240, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)',
              background: 'var(--surface-2)', color: 'var(--text)', fontSize: 12.5, fontFamily: 'inherit',
            }}
          />
          {([['all', 'Todos'], ['INCOME', 'Ingresos'], ['EXPENSE', 'Egresos']] as const).map(([v, label]) => (
            <button key={v} onClick={() => { setMovType(v); setMovPage(0) }}
              style={{
                padding: '5px 12px', borderRadius: 100, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                fontFamily: 'inherit',
                border: movType === v ? '1.5px solid var(--accent)' : '1.5px solid var(--border)',
                background: movType === v ? 'var(--accent-weak)' : 'transparent',
                color: movType === v ? 'var(--accent-text)' : 'var(--muted)',
              }}>
              {label}
            </button>
          ))}
        </div>

        {/* Movements table */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {isLoading ? (
            <div style={{ padding: '32px 22px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Cargando movimientos…</div>
          ) : filteredMovs.length === 0 ? (
            <div style={{ padding: '48px 22px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
              {movements.length === 0
                ? 'Sin movimientos aún. Los pagos realizados desde esta cuenta aparecerán aquí.'
                : 'Sin movimientos que coincidan con los filtros.'}
            </div>
          ) : (
            <table className="erp-table" style={{ ...tableStyle, fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th style={thStyle}>Fecha</th>
                  <th style={thStyle}>Tipo</th>
                  <th style={thStyle}>Concepto</th>
                  <th style={thStyle}>Documento</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Monto</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Saldo anterior</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Saldo posterior</th>
                </tr>
              </thead>
              <tbody>
                {pagedMovs.map(m => (
                  <tr key={m.id}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={tdStyle}>{new Date(m.movementDate).toLocaleDateString('es-CO')}</td>
                    <td style={tdStyle}>
                      <span style={{
                        fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 100,
                        background: m.movementType === 'INCOME'
                          ? 'color-mix(in srgb, var(--pos) 15%, transparent)'
                          : 'color-mix(in srgb, var(--neg) 15%, transparent)',
                        color: m.movementType === 'INCOME' ? 'var(--pos)' : 'var(--neg)',
                      }}>
                        {m.movementType === 'INCOME' ? 'Ingreso' : 'Egreso'}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>
                      {m.concept}
                    </td>
                    <td style={{ ...tdStyle, fontSize: 11.5, color: 'var(--muted)', fontFamily: 'monospace' }}>
                      {m.relatedDocument ?? '—'}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 700, color: m.movementType === 'INCOME' ? 'var(--pos)' : 'var(--neg)' }}>
                      {m.movementType === 'EXPENSE' ? '− ' : '+ '}{formatCOP(m.amount)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--text-2)' }}>{formatCOP(m.balanceBefore)}</td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>{formatCOP(m.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <PaginationFooter total={filteredMovs.length} page={movPage} pageSize={MOV_PAGE_SIZE}
          onPage={setMovPage} unit="movimientos" />
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '14px 22px', borderTop: '1px solid var(--border)' }}>
          <GhostBtn onClick={onClose}>Cerrar</GhostBtn>
        </div>
      </div>
    </div>
  )
}

// ── Account card ──────────────────────────────────────────────────────────────

function AccountCard({
  account, onClick, onEdit, onDelete,
}: {
  account: FinancialAccountDto
  onClick: () => void
  onEdit: (e: React.MouseEvent) => void
  onDelete: (e: React.MouseEvent) => void
}) {
  const colors = TYPE_COLOR[account.accountType]
  const isNegative = account.currentBalance < 0

  return (
    <div
      style={{
        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14,
        padding: '20px', transition: 'box-shadow 0.15s, border-color 0.15s',
        boxShadow: 'var(--shadow-sm)', display: 'flex', flexDirection: 'column',
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 20px rgba(0,0,0,0.1)'
        ;(e.currentTarget as HTMLDivElement).style.borderColor = 'var(--accent)'
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-sm)'
        ;(e.currentTarget as HTMLDivElement).style.borderColor = 'var(--border)'
      }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AccountIcon type={account.accountType} color={colors.color} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', lineHeight: 1.3 }}>{account.name}</div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>{TYPE_LABEL[account.accountType]}</div>
          </div>
        </div>
        <span style={{
          fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 100,
          background: account.status === 'ACTIVE' ? 'color-mix(in srgb, var(--pos) 15%, transparent)' : 'var(--bg)',
          color: account.status === 'ACTIVE' ? 'var(--pos)' : 'var(--muted)',
        }}>
          {account.status === 'ACTIVE' ? 'Activa' : 'Inactiva'}
        </span>
      </div>

      {/* Balance section */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
        <div>
          <div style={{ fontSize: 10.5, color: 'var(--faint)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 4 }}>Saldo inicial</div>
          <div style={{ fontSize: 13, color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }}>{formatCOP(account.initialBalance)}</div>
        </div>
        <div>
          <div style={{ fontSize: 10.5, color: 'var(--faint)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 4 }}>Saldo actual</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: isNegative ? 'var(--neg)' : 'var(--pos)', fontVariantNumeric: 'tabular-nums' }}>
            {formatCOP(account.currentBalance)}
          </div>
        </div>
      </div>

      {/* Footer: actions */}
      <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            onClick={onEdit}
            title="Editar cuenta"
            style={{
              padding: '5px 12px', borderRadius: 7, border: '1px solid var(--border)',
              background: 'var(--surface-2)', color: 'var(--text-2)', cursor: 'pointer',
              fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
            }}
          >
            Editar
          </button>
          <button
            onClick={onDelete}
            title="Eliminar cuenta"
            style={{
              padding: '5px 12px', borderRadius: 7, border: '1px solid color-mix(in srgb, var(--neg) 30%, transparent)',
              background: 'color-mix(in srgb, var(--neg) 8%, transparent)', color: 'var(--neg)',
              cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
            }}
          >
            Eliminar
          </button>
        </div>
        <button
          onClick={onClick}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          <span style={{ fontSize: 11.5, color: 'var(--accent-text)', fontWeight: 600 }}>Ver movimientos →</span>
        </button>
      </div>
    </div>
  )
}

function AccountIcon({ type, color }: { type: FinancialAccountType; color: string }) {
  if (type === 'CASH') return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
      <rect x="1.5" y="4" width="13" height="8.5" rx="1.5" stroke={color} strokeWidth="1.4"/>
      <circle cx="8" cy="8.25" r="2" stroke={color} strokeWidth="1.4"/>
    </svg>
  )
  if (type === 'BANK') return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
      <path d="M8 1.5L14 4.5v1H2v-1L8 1.5z" stroke={color} strokeWidth="1.4" strokeLinejoin="round"/>
      <rect x="3" y="5.5" width="2" height="6" rx="0.5" fill={color} opacity=".7"/>
      <rect x="7" y="5.5" width="2" height="6" rx="0.5" fill={color}/>
      <rect x="11" y="5.5" width="2" height="6" rx="0.5" fill={color} opacity=".7"/>
      <path d="M2 12.5h12" stroke={color} strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  )
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="3" width="12" height="10" rx="2" stroke={color} strokeWidth="1.4"/>
      <path d="M5 8h6M5 10.5h3" stroke={color} strokeWidth="1.4" strokeLinecap="round"/>
    </svg>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function CashBanks() {
  const [formTarget, setFormTarget]   = useState<FinancialAccountDto | null | 'new'>(null)
  const [deleteTarget, setDeleteTarget] = useState<FinancialAccountDto | null>(null)
  const [movTarget, setMovTarget]     = useState<FinancialAccountDto | null>(null)

  const { data: accounts = [], isLoading } = useQuery<FinancialAccountDto[]>({
    queryKey: ['financial-accounts'],
    queryFn: cashBanksApi.listAll,
  })

  const totalBalance   = accounts.reduce((s, a) => s + a.currentBalance, 0)
  const cashBalance    = accounts.filter(a => a.accountType === 'CASH').reduce((s, a) => s + a.currentBalance, 0)
  const bankBalance    = accounts.filter(a => a.accountType === 'BANK').reduce((s, a) => s + a.currentBalance, 0)
  const digitalBalance = accounts.filter(a => a.accountType === 'DIGITAL_WALLET').reduce((s, a) => s + a.currentBalance, 0)

  return (
    <div style={{ padding: '24px 26px 40px', display: 'flex', flexDirection: 'column', gap: 20, animation: 'fadeUp 0.25s ease' }}>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        <KpiCard label="Total en cuentas"     value={formatCOP(totalBalance)} />
        <KpiCard label="Total en cajas"       value={formatCOP(cashBalance)}    trendPositive />
        <KpiCard label="Total en bancos"      value={formatCOP(bankBalance)}    trendPositive />
        <KpiCard label="Billeteras digitales" value={formatCOP(digitalBalance)} trendPositive />
      </div>

      {/* Accounts list */}
      <Card>
        <CardHeader title="Cuentas financieras" action={
          <PrimaryBtn onClick={() => setFormTarget('new')}>+ Nueva cuenta</PrimaryBtn>
        } />

        <div style={{ padding: '18px' }}>
          {isLoading ? (
            <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13, padding: '32px 0' }}>
              Cargando cuentas…
            </div>
          ) : accounts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 0' }}>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
                No hay cuentas financieras aún. Crea una para comenzar.
              </div>
              <PrimaryBtn onClick={() => setFormTarget('new')}>+ Nueva cuenta</PrimaryBtn>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
              {accounts.map(a => (
                <AccountCard
                  key={a.id}
                  account={a}
                  onClick={() => setMovTarget(a)}
                  onEdit={e => { e.stopPropagation(); setFormTarget(a) }}
                  onDelete={e => { e.stopPropagation(); setDeleteTarget(a) }}
                />
              ))}
            </div>
          )}
        </div>
      </Card>

      {formTarget !== null && (
        <AccountFormModal
          account={formTarget === 'new' ? null : formTarget}
          onClose={() => setFormTarget(null)}
        />
      )}
      {deleteTarget && (
        <DeleteAccountModal
          account={deleteTarget}
          onClose={() => setDeleteTarget(null)}
        />
      )}
      {movTarget && (
        <MovementsModal account={movTarget} onClose={() => setMovTarget(null)} />
      )}
    </div>
  )
}
