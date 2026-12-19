import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, Download, Ellipsis, Plus, RefreshCw, Search, SlidersHorizontal, Sparkles, TrendingUp } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'
import { DashboardLayout, PageHeading } from '../components/Layout'
import Modal from '../components/ui/Modal'
import DishImage from '../components/ui/DishImage'
import { categories as seedCategories, initialTables, inventory as stockData, salesData } from '../data/mockData'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'
import { formatINR } from '../utils/formatINR'
import AdminReservations from './AdminReservations'

const money = formatINR
const mockPaymentData = [{ name: 'UPI', value: 54, color: '#B96B45' }, { name: 'Cash', value: 28, color: '#173F35' }, { name: 'Card', value: 18, color: '#4B7F71' }]
const mockTopItems = [{ name: 'Butter Chicken', sold: 82 }, { name: 'Paneer Tikka', sold: 71 }, { name: 'Hyderabadi Biryani', sold: 64 }, { name: 'Dal Makhani', sold: 58 }, { name: 'Masala Dosa', sold: 46 }]
const mockRecentOrders = [
  { id: '#1042', guest: 'A. Sharma', table: 'T06', amount: 1120, status: 'Preparing' },
  { id: '#1041', guest: 'Walk-in', table: 'T02', amount: 860, status: 'Pending' },
  { id: '#1040', guest: 'M. Iyer', table: 'T05', amount: 1240, status: 'Ready' },
  { id: '#1039', guest: 'R. Singh', table: 'T03', amount: 640, status: 'Served' }
]
const toDateStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function MetricCard({ label, value, delta, icon: Icon }) {
  const positive = !String(delta).startsWith('-')
  return <div className="panel card-hover" style={{ padding: 18 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}><span className="stat-label">{label}</span><span style={{ display: 'grid', width: 31, height: 31, placeItems: 'center', borderRadius: 9, color: 'var(--gold)', background: 'rgba(201,162,77,.12)' }}><Icon size={15} /></span></div>
    <div className="stat-value">{value}</div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 8, fontSize: 9, color: positive ? '#59b597' : '#e27e89' }}>{positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}<b>{delta}</b></div>
  </div>
}

function DashboardOverview() {
  const { tables = [] } = useApp()
  const [range, setRange] = useState('all')
  const [overview, setOverview] = useState(useMock ? { revenue: 58400, orders: 97, reservations: 24, lowStock: 2 } : { revenue: 0, orders: 0, reservations: 0, lowStock: 0 })
  const [series, setSeries] = useState(useMock ? salesData : [])
  const [favourites, setFavourites] = useState(useMock ? mockTopItems : [])
  const [paymentMethods, setPaymentMethods] = useState(useMock ? mockPaymentData : [])
  const [stockItems, setStockItems] = useState(useMock ? stockData : [])
  const [recentOrders, setRecentOrders] = useState(useMock ? mockRecentOrders : [])
  const [refreshTick, setRefreshTick] = useState(0)

  const occupiedCount = tables.filter((t) => t?.status === 'Occupied' || t?.status === 'Needs bill').length
  const totalTables = tables.length || (useMock ? 8 : 0)
  const occupiedPct = totalTables ? Math.round((occupiedCount / totalTables) * 100) : 0

  useEffect(() => {
    if (useMock) return undefined
    let active = true
    const params = {}
    if (range === 'week') {
      const from = new Date()
      from.setDate(from.getDate() - 7)
      params.from = toDateStr(from)
      params.to = toDateStr(new Date())
    } else if (range === 'month') {
      const from = new Date()
      from.setDate(from.getDate() - 30)
      params.from = toDateStr(from)
      params.to = toDateStr(new Date())
    }
    Promise.all([
      endpoints.reports.summary(params),
      endpoints.reports.salesByDay(params),
      endpoints.reports.topItems(params),
      endpoints.reports.paymentSplit(params),
      endpoints.inventory.list({ limit: 100 }),
      endpoints.orders.list({ limit: 8 })
    ]).then(([summaryResponse, salesResponse, topResponse, paymentResponse, invResponse, ordersResponse]) => {
      if (!active) return
      const daily = Array.isArray(salesResponse.data) ? salesResponse.data : []
      const top = Array.isArray(topResponse.data) ? topResponse.data : []
      const methods = Array.isArray(paymentResponse.data) ? paymentResponse.data : []
      const invRows = Array.isArray(invResponse.data?.items) ? invResponse.data.items : []
      const orderRows = Array.isArray(ordersResponse.data?.items) ? ordersResponse.data.items : []

      setOverview(summaryResponse.data || { revenue: 0, orders: 0, reservations: 0, lowStock: 0 })
      setSeries(daily.map((row) => ({ day: row._id, sales: row.revenue, orders: row.orders })))
      setFavourites(top.map((row) => ({ name: row.name, sold: row.quantity })))
      const total = methods.reduce((sum, row) => sum + row.amount, 0)
      setPaymentMethods(methods.map((row, index) => ({
        name: String(row._id || 'OTHER').toUpperCase(),
        value: total ? Math.round((row.amount / total) * 100) : 0,
        color: ['#B96B45', '#173F35', '#4B7F71'][index % 3]
      })))
      setStockItems(invRows.map((row) => ({
        name: row.name,
        stock: row.stock,
        unit: row.unit,
        threshold: row.reorderLevel,
        max: Math.max(row.stock * 1.25, row.reorderLevel * 3, 10)
      })).sort((a, b) => (a.stock - a.threshold) - (b.stock - b.threshold)))
      setRecentOrders(orderRows.map((o) => ({
        id: `#${String(o._id || '').slice(-4).toUpperCase()}`,
        guest: o.waiter?.name || 'Dining guests',
        table: o.table?.number || o.table?.name || '—',
        amount: o.subtotal || 0,
        status: String(o.status || 'open').replace(/\b\w/g, (l) => l.toUpperCase())
      })))
    }).catch((error) => {
      if (active) {
        console.error('Unable to load admin reports:', error)
        toast.error('Could not load live dashboard reports.')
      }
    })
    return () => { active = false }
  }, [range, refreshTick])

  const lowStockCount = stockItems.filter((item) => item.stock <= item.threshold).length
  const totalPayments = paymentMethods.reduce((sum, item) => sum + item.value, 0)

  return <>
    <PageHeading eyebrow={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} title="Namaste, here's today's service." copy="A live view of Rasoi Royale." right={<button className="btn btn-quiet" onClick={() => { setRefreshTick((v) => v + 1); toast.success('Dashboard refreshed') }}><RefreshCw size={14} /> Refresh</button>} />
    <div className="metrics-grid">
      <MetricCard label="Total revenue" value={formatINR(overview.revenue || 0)} delta={range === 'week' ? 'Last 7 days' : range === 'month' ? 'Last 30 days' : 'Paid bills'} icon={TrendingUp} />
      <MetricCard label="Orders placed" value={overview.orders || 0} delta="All orders" icon={Sparkles} />
      <MetricCard label="Reservations" value={overview.reservations || 0} delta="Total bookings" icon={SlidersHorizontal} />
      <MetricCard label="Tables occupied" value={`${occupiedCount} / ${totalTables}`} delta={`${occupiedPct}% occupancy`} icon={Ellipsis} />
    </div>
    <div className="dashboard-charts" style={{ marginTop: 18 }}>
      <section className="panel" style={{ minWidth: 0, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 10 }}>
          <div><div className="eyebrow">Revenue overview</div><div className="serif" style={{ marginTop: 3, fontSize: 26 }}>Paid sales <span style={{ fontFamily: 'Poppins', fontSize: 13, color: 'var(--text)' }}>{formatINR(series.reduce((sum, row) => sum + (row.sales || 0), 0))}</span></div></div>
          <select className="field" aria-label="Revenue time range" value={range} onChange={(e) => setRange(e.target.value)} style={{ width: 130, height: 34, fontSize: 10 }}>
            <option value="all">All time</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>
        </div>
        <div style={{ width: '100%', height: 225, marginTop: 13 }}>
          {series.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#B96B45" stopOpacity={.28} /><stop offset="95%" stopColor="#B96B45" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={(value) => `₹${Math.round(value / 1000)}k`} /><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 9, fontSize: 11 }} formatter={(value) => [money(value), 'Revenue']} /><Area type="monotone" dataKey="sales" stroke="#B96B45" strokeWidth={2} fill="url(#salesFill)" activeDot={{ r: 4, fill: '#173F35' }} /></AreaChart></ResponsiveContainer>
            : <div className="muted" style={{ display: 'grid', height: '100%', placeItems: 'center', fontSize: 11 }}>No paid bills recorded in this period yet.</div>}
        </div>
      </section>
      <section className="panel" style={{ padding: 20 }}>
        <div className="eyebrow">Payment methods</div><div className="serif" style={{ marginTop: 3, fontSize: 26 }}>How guests paid</div>
        {paymentMethods.length && totalPayments > 0 ? <>
          <div style={{ position: 'relative', height: 170, marginTop: 8 }}><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={paymentMethods} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} paddingAngle={4} stroke="none">{paymentMethods.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 10 }} formatter={(value) => [`${value}%`, 'Share']} /></PieChart></ResponsiveContainer><div style={{ position: 'absolute', inset: '0', display: 'grid', placeContent: 'center', pointerEvents: 'none', textAlign: 'center' }}><b style={{ fontSize: 19 }}>{overview.orders || 0}</b><span className="muted" style={{ fontSize: 9 }}>orders</span></div></div>
          <div style={{ display: 'grid', gap: 10 }}>{paymentMethods.map((item) => <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 10 }}><span style={{ width: 7, height: 7, borderRadius: 2, background: item.color }} />{item.name}<span className="muted" style={{ marginLeft: 'auto' }}>{item.value}%</span></div>)}</div>
        </> : <div className="muted" style={{ height: 210, display: 'grid', placeItems: 'center', fontSize: 11 }}>No payments recorded yet.</div>}
      </section>
    </div>
    <div className="dashboard-charts lower" style={{ marginTop: 18 }}>
      <section className="panel" style={{ padding: 20 }}>
        <div className="eyebrow">Guest favourites</div><div className="serif" style={{ marginTop: 3, fontSize: 25 }}>Most-loved dishes</div>
        <div style={{ width: '100%', height: 205, marginTop: 10 }}>
          {favourites.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={favourites} layout="vertical" margin={{ left: 3, right: 14, top: 0, bottom: 0 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" hide /><YAxis dataKey="name" type="category" width={130} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} /><Tooltip cursor={{ fill: 'var(--gold-bg)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 10 }} /><Bar dataKey="sold" name="Orders" fill="#173F35" radius={[0, 5, 5, 0]} barSize={13} /></BarChart></ResponsiveContainer>
            : <div className="muted" style={{ display: 'grid', height: '100%', placeItems: 'center', fontSize: 11 }}>Top dishes will appear once bills are settled.</div>}
        </div>
      </section>
      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="eyebrow">Stock watch</div><div className="serif" style={{ marginTop: 3, fontSize: 25 }}>Kitchen pantry</div></div><span className={`badge ${lowStockCount > 0 ? 'amber' : 'green'}`}>{lowStockCount > 0 ? `${lowStockCount} low` : 'Healthy'}</span></div>
        {stockItems.length ? stockItems.slice(0, 4).map((item) => <div key={item.name} style={{ marginTop: 15 }}><div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7, fontSize: 10 }}><span>{item.name}</span><span className="muted">{item.stock} {item.unit}</span></div><div className="progress-track"><div className="progress-fill" style={{ width: `${Math.min(100, (item.stock / item.max) * 100)}%`, background: item.stock <= item.threshold ? '#b3394a' : undefined }} /></div></div>)
          : <div className="muted" style={{ padding: '44px 0', textAlign: 'center', fontSize: 11 }}>No inventory items added yet.</div>}
      </section>
    </div>
    <section className="panel" style={{ marginTop: 18, padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}><div><div className="eyebrow">Service at a glance</div><div className="serif" style={{ marginTop: 3, fontSize: 24 }}>Recent orders</div></div><span className="badge green">Live</span></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Order</th><th>Server</th><th>Table</th><th>Amount</th><th>Status</th></tr></thead><tbody>
        {recentOrders.length ? recentOrders.map((order) => <tr key={order.id}><td style={{ color: 'var(--gold)', fontWeight: 600 }}>{order.id}</td><td>{order.guest}</td><td>{order.table}</td><td>{formatINR(order.amount)}</td><td><span className={`badge ${order.status === 'Paid' || order.status === 'Ready' || order.status === 'Served' ? 'green' : order.status === 'Open' || order.status === 'Pending' ? 'amber' : 'gold'}`}>{order.status}</span></td></tr>)
          : <tr><td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>No orders placed yet.</td></tr>}
      </tbody></table></div>
    </section>
  </>
}

function DataTable({ headers, rows, empty = 'No records to show yet.' }) {
  return <div className="table-wrap"><table className="data-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={row.id || index}>{row.cells || row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>) : <tr><td colSpan={headers.length} style={{ padding: 36, textAlign: 'center', color: 'var(--muted)' }}>{empty}</td></tr>}</tbody></table></div>
}

function AdminModule({ section }) {
  const { menuItems: sourceMenuItems, user: currentUser, refreshMenu, refreshTables } = useApp()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState(sourceMenuItems.map((item) => ({ ...item, available: item.available ?? true })))
  const [tables, setTables] = useState(useMock ? initialTables : [])
  const [inventory, setInventory] = useState(useMock ? stockData : [])
  const [staff, setStaff] = useState(useMock ? [
    { name: 'Rasoi Administrator', email: 'admin@rasoi.com', role: 'Admin', status: 'Active' },
    { name: 'Rasoi Waiter', email: 'waiter@rasoi.com', role: 'Waiter', status: 'Active' },
    { name: 'Rasoi Kitchen', email: 'kitchen@rasoi.com', role: 'Kitchen', status: 'Active' }
  ] : [])
  const [reportRows, setReportRows] = useState(useMock ? salesData : [])
  const [reportSummary, setReportSummary] = useState(useMock ? { revenue: salesData.reduce((sum, row) => sum + row.sales, 0), orders: 601, reservations: 0 } : { revenue: 0, orders: 0, reservations: 0 })
  const [reportGst, setReportGst] = useState({ totalGST: 0 })
  const [reportRange, setReportRange] = useState({ from: '', to: '' })
  const [selectedTable, setSelectedTable] = useState(null)
  const [dialog, setDialog] = useState(false)
  const [savingNew, setSavingNew] = useState(false)

  const [newMenuDraft, setNewMenuDraft] = useState({ name: '', price: '240', category: 'Starters', foodType: 'veg', station: 'tandoor', prepTimeMin: '15', description: '', image: '' })
  const [newTableDraft, setNewTableDraft] = useState({ number: '', name: '', zone: 'Main Hall', capacity: '4' })
  const [newStaffDraft, setNewStaffDraft] = useState({ name: '', email: '', role: 'waiter', password: '' })
  const [newInvDraft, setNewInvDraft] = useState({ name: '', unit: 'kg', stock: '10', reorderLevel: '2', costPerUnit: '100' })

  const [editingItem, setEditingItem] = useState(null)
  const [itemDraft, setItemDraft] = useState({ name: '', price: '', category: 'Starters', foodType: 'veg', station: 'tandoor', prepTimeMin: '15', description: '', image: '' })
  const [categoryDialog, setCategoryDialog] = useState(false)
  const [categories, setCategories] = useState(useMock ? seedCategories : [])
  const [categoryRecords, setCategoryRecords] = useState([])
  const [newCategory, setNewCategory] = useState('')
  const [editingStaff, setEditingStaff] = useState(null)
  const [staffDraft, setStaffDraft] = useState({ name: '', role: 'Waiter' })
  const [editingTable, setEditingTable] = useState(false)
  const [tableDraft, setTableDraft] = useState({ name: '', label: '', zone: 'Main Hall', seats: 2 })
  const [movementModal, setMovementModal] = useState(null)
  const [movementDraft, setMovementDraft] = useState({ type: 'in', qty: '5', reason: 'Stock replenishment' })
  const [movementsLogOpen, setMovementsLogOpen] = useState(false)
  const [movementsList, setMovementsList] = useState([])
  const [category, setCategory] = useState('All categories')
  const qrRef = useRef(null)

  const titleMap = { menu: 'Menu management', tables: 'Tables & QR', reservations: 'Reservations', staff: 'Meet the team', inventory: 'Inventory', reports: 'Sales reports' }
  const headingCopy = { menu: 'A little care in every detail.', tables: 'Every seat, thoughtfully accounted for.', reservations: 'The people joining us tonight.', staff: 'The people who make every evening.', inventory: 'A considered kitchen is a prepared one.', reports: 'The numbers behind the good evenings.' }

  const loadSectionData = useCallback(async () => {
    if (useMock) return
    const fetchItems = async (label, request, setter, transform = (record) => record) => {
      try {
        const { data } = await request
        setter((Array.isArray(data?.items) ? data.items : []).map(transform))
      } catch (error) {
        console.error(`Unable to load ${label}:`, error)
        toast.error(`Could not load ${label}.`)
      }
    }
    fetchItems('menu categories', endpoints.categories.list(), (rows) => {
      setCategoryRecords(rows)
      setCategories(rows.map((row) => row.name))
    })
    if (section === 'menu') {
      fetchItems('menu items', endpoints.menu.list({ limit: 100, includeUnavailable: true }), setItems, (item) => ({
        ...item,
        id: item.id || item._id,
        category: typeof item.category === 'object' ? item.category.name : item.category,
        categoryId: typeof item.category === 'object' ? (item.category._id || item.category.id) : (item.categoryId || item.category),
        veg: item.foodType === 'veg' || item.foodType === 'jain',
        prep: item.prepTimeMin ?? 15,
        available: item.isAvailable ?? true
      }))
    }
    if (section === 'tables') {
      fetchItems('tables', endpoints.tables.list({ limit: 100 }), (rows) => {
        const mapped = rows.map((row) => ({
          ...row,
          id: row._id,
          label: row.name,
          name: row.number,
          seats: row.capacity,
          status: row.status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
        }))
        setTables(mapped)
        setSelectedTable((prev) => prev || mapped[0] || null)
      })
    }
    if (section === 'inventory') {
      fetchItems('inventory', endpoints.inventory.list({ limit: 100 }), setInventory, (row) => ({
        ...row,
        id: row._id,
        max: Math.max(row.stock * 1.25, row.reorderLevel * 3, 10),
        threshold: row.reorderLevel
      }))
    }
    if (section === 'staff') {
      fetchItems('staff', endpoints.staff.list({ limit: 100 }), setStaff, (row) => ({
        ...row,
        id: row._id,
        role: row.role[0].toUpperCase() + row.role.slice(1),
        status: row.isActive ? 'Active' : 'Inactive'
      }))
    }
  }, [section])

  useEffect(() => {
    loadSectionData()
  }, [loadSectionData])

  useEffect(() => {
    if (useMock || section !== 'reports') return undefined
    let active = true
    const params = Object.fromEntries(Object.entries(reportRange).filter(([, value]) => value))
    Promise.all([
      endpoints.reports.summary(params),
      endpoints.reports.salesByDay(params),
      endpoints.reports.gst(params)
    ]).then(([summaryResponse, salesResponse, gstResponse]) => {
      if (!active) return
      setReportSummary(summaryResponse.data || { revenue: 0, orders: 0, reservations: 0 })
      setReportRows((Array.isArray(salesResponse.data) ? salesResponse.data : []).map((row) => ({
        day: row._id,
        sales: row.revenue,
        orders: row.orders
      })))
      setReportGst(Array.isArray(gstResponse.data) ? gstResponse.data[0] || { totalGST: 0 } : { totalGST: 0 })
    }).catch((error) => {
      if (active) {
        console.error('Unable to load sales reports:', error)
        toast.error('Could not load sales reports.')
      }
    })
    return () => { active = false }
  }, [section, reportRange])

  useEffect(() => {
    if (useMock || section !== 'menu') {
      setItems(sourceMenuItems.map((item) => ({ ...item, available: item.available ?? true })))
    }
  }, [sourceMenuItems, section])

  const matches = (value) => String(value).toLowerCase().includes(query.toLowerCase())

  const exportCsv = () => {
    const csv = ['Day,Sales,Orders', ...reportRows.map((row) => `${row.day},${row.sales},${row.orders}`)].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'rasoi-royale-sales.csv'
    link.click()
    URL.revokeObjectURL(link.href)
    toast.success('Sales report exported')
  }

  const addNew = async (event) => {
    event?.preventDefault()
    if (savingNew) return
    setSavingNew(true)
    try {
      if (section === 'menu') {
        if (!newMenuDraft.name.trim() || Number(newMenuDraft.price) < 0) return toast.error('Enter a dish name and valid price.')
        if (!useMock) {
          const catRecord = categoryRecords.find((entry) => entry.name === newMenuDraft.category) || categoryRecords[0]
          if (!catRecord) throw new Error('Create a menu category before adding dishes.')
          const { data } = await endpoints.menu.create({
            name: newMenuDraft.name.trim(),
            category: catRecord._id,
            price: Number(newMenuDraft.price) || 0,
            description: newMenuDraft.description.trim() || 'A new Rasoi Royale favourite',
            foodType: newMenuDraft.foodType,
            spiceLevel: 1,
            prepTimeMin: Number(newMenuDraft.prepTimeMin) || 15,
            station: newMenuDraft.station,
            tags: [],
            image: newMenuDraft.image.trim(),
            isAvailable: true,
            isBestseller: false
          })
          setItems((current) => [...current, {
            ...data,
            id: data._id || data.id,
            category: catRecord.name,
            categoryId: catRecord._id,
            prep: data.prepTimeMin ?? 15,
            available: data.isAvailable ?? true,
            veg: data.foodType === 'veg' || data.foodType === 'jain'
          }])
          refreshMenu()
        } else {
          setItems((current) => [...current, {
            id: Date.now(),
            name: newMenuDraft.name.trim(),
            category: newMenuDraft.category,
            price: Number(newMenuDraft.price) || 180,
            description: newMenuDraft.description.trim() || 'A new Rasoi Royale favourite',
            image: newMenuDraft.image.trim() || 'photo-1631452180519-c014fe946bc7',
            veg: newMenuDraft.foodType === 'veg' || newMenuDraft.foodType === 'jain',
            popular: 70,
            prep: Number(newMenuDraft.prepTimeMin) || 15,
            available: true
          }])
        }
        setNewMenuDraft({ name: '', price: '240', category: categories[0] || 'Starters', foodType: 'veg', station: 'tandoor', prepTimeMin: '15', description: '', image: '' })
      }
      if (section === 'tables') {
        const number = newTableDraft.number.trim().toUpperCase()
        if (!number) return toast.error('Enter a table number.')
        const capacity = Math.max(1, Number(newTableDraft.capacity) || 4)
        const zone = newTableDraft.zone.trim() || 'Main Hall'
        const label = newTableDraft.name.trim() || `${zone} ${number}`
        if (!useMock) {
          const { data } = await endpoints.tables.create({ number, name: label, capacity, zone })
          setTables((current) => [...current, { ...data, id: data._id || data.id, label: data.name, name: data.number, seats: data.capacity, status: 'Available' }])
          refreshTables()
        } else {
          setTables((current) => [...current, { id: Date.now(), name: number, label, seats: capacity, status: 'Available', zone }])
        }
        setNewTableDraft({ number: '', name: '', zone: 'Main Hall', capacity: '4' })
      }
      if (section === 'staff') {
        if (!newStaffDraft.name.trim() || !newStaffDraft.email.trim()) return toast.error('Enter name and email.')
        if (!useMock && newStaffDraft.password.length < 8) return toast.error('Password must be at least 8 characters.')
        if (!useMock) {
          const { data } = await endpoints.staff.create({
            name: newStaffDraft.name.trim(),
            email: newStaffDraft.email.trim(),
            role: newStaffDraft.role,
            password: newStaffDraft.password
          })
          setStaff((current) => [...current, {
            id: data.id || data._id,
            name: data.name,
            email: data.email,
            role: data.role[0].toUpperCase() + data.role.slice(1),
            status: data.isActive ? 'Active' : 'Inactive'
          }])
        } else {
          setStaff((current) => [...current, {
            id: Date.now(),
            name: newStaffDraft.name.trim(),
            email: newStaffDraft.email.trim(),
            role: newStaffDraft.role[0].toUpperCase() + newStaffDraft.role.slice(1),
            status: 'Active'
          }])
        }
        setNewStaffDraft({ name: '', email: '', role: 'waiter', password: '' })
      }
      if (section === 'inventory') {
        if (!newInvDraft.name.trim()) return toast.error('Enter an ingredient name.')
        const payload = {
          name: newInvDraft.name.trim(),
          unit: newInvDraft.unit,
          stock: Math.max(0, Number(newInvDraft.stock) || 0),
          reorderLevel: Math.max(0, Number(newInvDraft.reorderLevel) || 0),
          costPerUnit: Math.max(0, Number(newInvDraft.costPerUnit) || 0)
        }
        if (!useMock) {
          const { data } = await endpoints.inventory.create(payload)
          setInventory((current) => [...current, {
            ...data,
            id: data._id || data.id,
            max: Math.max(data.stock * 1.25, data.reorderLevel * 3, 10),
            threshold: data.reorderLevel
          }])
        } else {
          setInventory((current) => [...current, {
            ...payload,
            id: Date.now(),
            max: Math.max(payload.stock * 1.25, payload.reorderLevel * 3, 10),
            threshold: payload.reorderLevel
          }])
        }
        setNewInvDraft({ name: '', unit: 'kg', stock: '10', reorderLevel: '2', costPerUnit: '100' })
      }
      setDialog(false)
      toast.success(`${section === 'tables' ? 'Table' : section === 'staff' ? 'Team member' : section === 'inventory' ? 'Stock item' : 'Menu item'} added`)
    } catch (error) {
      const fieldMsg = error.response?.data?.errors?.[0]?.msg
      toast.error(fieldMsg || error.message || `Could not add ${section}.`)
    } finally {
      setSavingNew(false)
    }
  }

  const pageAction = section === 'reports'
    ? <button className="btn btn-primary" onClick={exportCsv}><Download size={14} /> Export CSV</button>
    : ['menu', 'tables', 'staff', 'inventory'].includes(section) ? <button className="btn btn-primary" onClick={() => setDialog(true)}><Plus size={14} /> Add {section === 'menu' ? 'item' : section === 'tables' ? 'table' : section === 'staff' ? 'team member' : 'stock item'}</button> : null

  const filteredMenu = useMemo(() => items.filter((item) => matches(item.name) && (category === 'All categories' || item.category === category)), [items, query, category])

  const saveItem = async () => {
    if (!itemDraft.name.trim() || Number(itemDraft.price) <= 0) return toast.error('Enter a dish name and a price greater than zero.')
    try {
      if (!useMock) {
        const categoryId = categoryRecords.find((entry) => entry.name === itemDraft.category)?._id || editingItem.categoryId
        if (!categoryId) throw new Error('Choose a valid menu category.')
        await endpoints.menu.update(editingItem.id, {
          name: itemDraft.name.trim(),
          price: Number(itemDraft.price),
          category: categoryId,
          description: itemDraft.description.trim(),
          foodType: itemDraft.foodType || 'veg',
          spiceLevel: editingItem.spiceLevel || 0,
          prepTimeMin: Number(itemDraft.prepTimeMin) || 15,
          station: itemDraft.station || 'tandoor',
          tags: editingItem.tags || [],
          image: itemDraft.image.trim(),
          isAvailable: editingItem.available,
          isBestseller: editingItem.isBestseller || false
        })
        refreshMenu()
      }
      setItems((current) => current.map((item) => item.id === editingItem.id ? {
        ...item,
        name: itemDraft.name.trim(),
        price: Number(itemDraft.price),
        category: itemDraft.category,
        description: itemDraft.description.trim(),
        foodType: itemDraft.foodType,
        station: itemDraft.station,
        prep: Number(itemDraft.prepTimeMin) || 15,
        image: itemDraft.image.trim() || item.image
      } : item))
      setEditingItem(null)
      toast.success('Menu item updated')
    } catch (error) { toast.error(error.message || 'Could not update the menu item.') }
  }

  const saveStaff = async () => {
    if (!staffDraft.name.trim()) return toast.error('A team member needs a name.')
    try {
      if (!useMock) await endpoints.staff.update(editingStaff.id, { name: staffDraft.name.trim(), email: editingStaff.email, role: staffDraft.role.toLowerCase() })
      setStaff((current) => current.map((person) => person.email === editingStaff.email ? { ...person, name: staffDraft.name.trim(), role: staffDraft.role } : person))
      setEditingStaff(null)
      toast.success('Team member updated')
    } catch (error) { toast.error(error.message || 'Could not update this account.') }
  }

  const saveTable = async () => {
    if (!tableDraft.name.trim() || Number(tableDraft.seats) < 1) return toast.error('Enter a table number and at least one seat.')
    const updated = {
      ...selectedTable,
      name: tableDraft.name.trim().toUpperCase(),
      label: tableDraft.label.trim() || tableDraft.name.trim().toUpperCase(),
      zone: tableDraft.zone.trim() || 'Main Hall',
      seats: Number(tableDraft.seats)
    }
    try {
      if (!useMock) {
        await endpoints.tables.update(selectedTable.id, { number: updated.name, name: updated.label, zone: updated.zone, capacity: updated.seats })
        refreshTables()
      }
      setTables((current) => current.map((table) => table.id === selectedTable.id ? updated : table))
      setSelectedTable(updated)
      setEditingTable(false)
      toast.success('Table updated')
    } catch (error) { toast.error(error.message || 'Could not update this table.') }
  }

  const addCategory = async () => {
    const name = newCategory.trim()
    if (!name || categories.includes(name)) return
    try {
      let created = { name }
      if (!useMock) {
        const { data } = await endpoints.categories.create({ name, nameHindi: '', sortOrder: categories.length + 1 })
        created = data
        refreshMenu()
      }
      setCategories((current) => [...current, name])
      setCategoryRecords((current) => [...current, created])
      setNewCategory('')
      toast.success('Category added')
    } catch (error) {
      toast.error(error.message || 'Could not add the category.')
    }
  }

  const removeCategory = async (name) => {
    const record = categoryRecords.find((entry) => entry.name === name)
    try {
      if (!useMock && record?._id) {
        await endpoints.categories.remove(record._id)
        refreshMenu()
      }
      setCategories((current) => current.filter((entry) => entry !== name))
      setCategoryRecords((current) => current.filter((entry) => entry.name !== name))
      toast.success('Category removed')
    } catch (error) {
      toast.error(error.message || 'Could not remove the category.')
    }
  }

  const submitMovement = async (event) => {
    event.preventDefault()
    if (!movementModal) return
    const qty = Number(movementDraft.qty)
    if (!Number.isFinite(qty) || qty <= 0) return toast.error('Enter a quantity greater than zero.')
    if (!movementDraft.reason.trim()) return toast.error('Enter a reason for the stock movement.')
    try {
      if (!useMock && movementModal.id) {
        const { data } = await endpoints.inventory.recordMovement({
          item: movementModal.id,
          type: movementDraft.type,
          qty,
          reason: movementDraft.reason.trim()
        })
        const updatedItem = data?.item
        setInventory((current) => current.map((stock) => stock.id === movementModal.id ? {
          ...stock,
          stock: updatedItem?.stock ?? stock.stock,
          max: Math.max((updatedItem?.stock ?? stock.stock) * 1.25, stock.threshold * 3, 10)
        } : stock))
      } else {
        const delta = movementDraft.type === 'in' ? qty : -qty
        setInventory((current) => current.map((stock) => stock.name === movementModal.name ? { ...stock, stock: Math.max(0, Number((stock.stock + delta).toFixed(2))) } : stock))
      }
      toast.success(`Stock ${movementDraft.type === 'in' ? 'added' : 'deducted'} for ${movementModal.name}`)
      setMovementModal(null)
    } catch (error) {
      toast.error(error.message || 'Could not record stock movement.')
    }
  }

  const openMovementHistory = async () => {
    setMovementsLogOpen(true)
    if (useMock) {
      setMovementsList([])
      return
    }
    try {
      const { data } = await endpoints.inventory.movements({ limit: 50 })
      setMovementsList(Array.isArray(data?.items) ? data.items : [])
    } catch (error) {
      toast.error(error.message || 'Could not load movement history.')
    }
  }

  return <>
    <PageHeading eyebrow={`Rasoi Royale · ${section}`} title={titleMap[section]} copy={headingCopy[section]} right={pageAction} />
    {section === 'menu' && <section className="panel" style={{ padding: 18 }}>
      <div className="module-toolbar"><div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 320 }}><Search size={14} style={{ position: 'absolute', top: 13, left: 12, color: 'var(--muted)' }} /><input className="field" placeholder="Search dishes…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} /></div>
        <select className="field" aria-label="Filter menu category" value={category} onChange={(e) => setCategory(e.target.value)} style={{ width: 170 }}><option>All categories</option>{categories.map((entry) => <option key={entry}>{entry}</option>)}</select>
        <button className="btn btn-quiet" onClick={() => setCategoryDialog(true)}><SlidersHorizontal size={14} /> Categories</button></div>
      <DataTable headers={['Dish', 'Category', 'Price', 'Prep time', 'Availability', 'Actions']} rows={filteredMenu.map((item) => ({
        id: item.id,
        cells: [
          <td key="dish"><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><DishImage item={item} alt={item.name} width={100} className="dish-thumb-sm" /><b>{item.name}</b></div></td>,
          <td key="cat">{item.category}</td>,
          <td key="price">{money(item.price)}</td>,
          <td key="prep">{item.prep} min</td>,
          <td key="avail"><button className={`badge ${item.available ? 'green' : 'red'}`} aria-label={`Toggle ${item.name} availability`} onClick={async () => { const available = !item.available; try { if (!useMock) { await endpoints.menu.availability(item.id, available); refreshMenu() } setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, available, isAvailable: available } : entry)) } catch (error) { toast.error(error.message || 'Could not change availability.') } }}>{item.available ? 'Available' : 'Unavailable'}</button></td>,
          <td key="act"><button aria-label={`Edit ${item.name}`} className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => { setEditingItem(item); setItemDraft({ name: item.name, price: item.price, category: item.category, foodType: item.foodType || 'veg', station: item.station || 'tandoor', prepTimeMin: String(item.prep || 15), description: item.description || '', image: item.image || '' }) }}><Ellipsis size={15} /></button></td>
        ]
      }))} empty="No dishes match this search." />
    </section>}
    {section === 'tables' && <div className="tables-admin-layout">
      <section className="panel" style={{ padding: 18 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}><div className="eyebrow">Dining room · {tables.length} tables</div><span className="badge green">Live</span></div><div className="admin-tables-grid">{tables.map((table) => <button key={table.id} onClick={() => setSelectedTable(table)} className="panel-raised card-hover" style={{ minHeight: 105, padding: 13, borderColor: selectedTable?.id === table.id ? 'var(--gold)' : 'var(--line)', color: 'var(--text)', textAlign: 'left' }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{table.name}</b><span className={`badge ${table.status === 'Available' ? 'green' : table.status === 'Reserved' ? 'gold' : table.status === 'Needs bill' ? 'red' : 'amber'}`}>{table.status}</span></div><div className="muted" style={{ marginTop: 13, fontSize: 10 }}>{table.seats} seats · {table.zone}</div></button>)}</div></section>
      <section className="panel qr-panel" style={{ padding: 22, textAlign: 'center' }}><div className="eyebrow">Table QR code</div><div className="serif" style={{ marginTop: 4, fontSize: 26 }}>{selectedTable ? selectedTable.name : 'Select a table'}</div><div className="muted" style={{ marginTop: 4, fontSize: 10 }}>Guests scan to open the digital menu</div><div ref={qrRef} style={{ display: 'grid', width: 180, height: 180, placeItems: 'center', margin: '19px auto', borderRadius: 14, background: '#fff' }}>{selectedTable ? <QRCodeSVG value={`${window.location.origin}/menu?table=${selectedTable.id}`} size={154} level="H" includeMargin /> : <div style={{ color: '#aaa', fontSize: 11 }}>Choose a table to generate</div>}</div>{selectedTable && <div style={{ marginBottom: 12 }}><a href={`/menu?table=${selectedTable.id}`} target="_blank" rel="noreferrer" className="muted" style={{ fontSize: 10, textDecoration: 'underline' }}>Open guest menu link ↗</a></div>}<div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}><button className="btn" disabled={!selectedTable} onClick={() => { const svg = qrRef.current?.querySelector('svg'); if (!svg) return; const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${selectedTable.name}-menu-qr.svg`; a.click(); URL.revokeObjectURL(a.href); toast.success('QR code downloaded') }}><Download size={13} /> Download</button><button className="btn btn-primary" disabled={!selectedTable} onClick={() => window.print()}>Print</button></div>{selectedTable && <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 9 }}><button className="btn btn-quiet" onClick={() => { setTableDraft({ name: selectedTable.name, label: selectedTable.label || selectedTable.name, zone: selectedTable.zone || 'Main Hall', seats: selectedTable.seats }); setEditingTable(true) }}>Edit table</button><button className="btn btn-quiet" style={{ color: '#e27e89' }} onClick={async () => { if (!window.confirm(`Remove ${selectedTable.name}?`)) return; try { if (!useMock) { await endpoints.tables.remove(selectedTable.id); refreshTables() } setTables((current) => current.filter((entry) => entry.id !== selectedTable.id)); setSelectedTable(null); toast.success('Table removed') } catch (error) { toast.error(error.message || 'Could not remove this table.') } }}>Remove</button></div>}</section>
    </div>}
    {section === 'staff' && <section className="panel" style={{ padding: 18 }}><div className="module-toolbar"><div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 320 }}><Search size={14} style={{ position: 'absolute', top: 13, left: 12, color: 'var(--muted)' }} /><input className="field" placeholder="Find a team member…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 36 }} /></div><span className="muted" style={{ fontSize: 10 }}>{staff.filter((item) => item.status === 'Active').length} active accounts</span></div>
      <DataTable headers={['Team member', 'Email', 'Role', 'Status', '']} rows={staff.filter((entry) => matches(entry.name) || matches(entry.email)).map((entry) => ({
        id: entry.id || entry.email,
        cells: [
          <td key="name"><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="avatar">{entry.name.split(' ').map((word) => word[0]).join('')}</span><b>{entry.name}</b></div></td>,
          <td key="email">{entry.email}</td>,
          <td key="role"><span className="badge gold">{entry.role}</span></td>,
          <td key="status"><span className={`badge ${entry.status === 'Active' ? 'green' : 'red'}`}>{entry.status}</span></td>,
          <td key="act"><div style={{ display: 'flex', gap: 5 }}><button className="btn btn-quiet" style={{ minHeight: 30, fontSize: 10 }} onClick={() => { setEditingStaff(entry); setStaffDraft({ name: entry.name, role: entry.role }) }}>Edit</button><button className="btn btn-quiet" style={{ minHeight: 30, fontSize: 10 }} onClick={async () => { const nextStatus = entry.status === 'Active' ? 'Inactive' : 'Active'; try { if (!useMock) await endpoints.staff.setActive(entry.id, nextStatus === 'Active'); setStaff((current) => current.map((person) => person.email === entry.email ? { ...person, status: nextStatus } : person)) } catch (error) { toast.error(error.message || 'Could not update this account.') } }}>{entry.status === 'Active' ? 'Deactivate' : 'Reactivate'}</button></div></td>
        ]
      }))} />
    </section>}
    {section === 'inventory' && <section className="panel" style={{ padding: 20 }}><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 17 }}><div><div className="eyebrow">Kitchen ingredients</div><div className="serif" style={{ fontSize: 25 }}>A fresh count</div></div><button className="btn" onClick={openMovementHistory}>Movement log</button></div><div style={{ display: 'grid', gap: 10 }}>{inventory.map((item) => <div key={item.id || item.name} className="panel-raised stock-row"><div style={{ flex: 1 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 11 }}><b>{item.name}</b><span style={{ color: item.stock <= item.threshold ? '#e27e89' : 'var(--muted)' }}>{item.stock} {item.unit} <span style={{ opacity: .7 }}>/ par {item.threshold} {item.unit}</span></span></div><div className="progress-track" style={{ marginTop: 10 }}><div className="progress-fill" style={{ width: `${Math.min(100, (item.stock / item.max) * 100)}%`, background: item.stock <= item.threshold ? '#b7312c' : undefined }} /></div>{item.stock <= item.threshold && <div style={{ marginTop: 6, color: '#e27e89', fontSize: 9 }}>Below par · reorder soon</div>}</div><button className="btn" style={{ minHeight: 32, fontSize: 10 }} onClick={() => { setMovementModal(item); setMovementDraft({ type: 'in', qty: '5', reason: 'Stock replenishment' }) }}><Plus size={13} /> Adjust stock</button></div>)}</div></section>}
    {section === 'reports' && <><div className="metrics-grid"><MetricCard label="Gross sales" value={formatINR(reportSummary.revenue || 0)} delta="Selected period" icon={TrendingUp} /><MetricCard label="Average check" value={formatINR(reportSummary.orders ? reportSummary.revenue / reportSummary.orders : 0)} delta="Paid sales" icon={Sparkles} /><MetricCard label="Orders" value={reportSummary.orders || 0} delta="Selected period" icon={SlidersHorizontal} /><MetricCard label="GST collected" value={formatINR(reportGst.totalGST || 0)} delta="CGST + SGST" icon={Ellipsis} /></div><section className="panel" style={{ marginTop: 18, padding: 20 }}><div className="module-toolbar"><div><div className="eyebrow">Sales performance</div><div className="serif" style={{ fontSize: 26 }}>Sales at a glance</div></div><div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginLeft: 'auto', alignItems: 'center' }}><input className="field date-field" aria-label="Report start date" type="date" value={reportRange.from} onChange={(event) => setReportRange((range) => ({ ...range, from: event.target.value }))} /><input className="field date-field" aria-label="Report end date" type="date" value={reportRange.to} onChange={(event) => setReportRange((range) => ({ ...range, to: event.target.value }))} />{(reportRange.from || reportRange.to) && <button className="btn btn-quiet" style={{ minHeight: 38, fontSize: 10 }} onClick={() => setReportRange({ from: '', to: '' })}>Clear</button>}</div></div><div style={{ height: 280, marginTop: 15 }}>{reportRows.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={reportRows}><defs><linearGradient id="reportFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d4a53c" stopOpacity=".25" /><stop offset="95%" stopColor="#d4a53c" stopOpacity="0" /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} /><YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={(value) => formatINR(value)} /><Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 11 }} formatter={(value) => [money(value), 'Revenue']} /><Area dataKey="sales" name="Revenue" stroke="#d4a53c" fill="url(#reportFill)" strokeWidth={2} /></AreaChart></ResponsiveContainer> : <div className="muted" style={{ height: '100%', display: 'grid', placeItems: 'center', fontSize: 12 }}>No paid bills recorded in this date range yet.</div>}</div><DataTable headers={['Day', 'Gross sales', 'Orders', 'Average order']} rows={reportRows.map((row) => [row.day, money(row.sales), row.orders, money(row.orders ? Math.round(row.sales / row.orders) : 0)])} /></section></>}

    <Modal open={dialog} onClose={() => setDialog(false)} ariaLabel={`Add ${section}`}>
      <form onSubmit={addNew}>
        <div className="eyebrow">Rasoi Royale</div>
        <h2 className="serif" style={{ margin: '4px 0 16px', fontSize: 29 }}>Add {section === 'tables' ? 'a table' : section === 'staff' ? 'a team member' : section === 'inventory' ? 'a stock item' : 'a menu item'}</h2>
        {section === 'menu' && <div style={{ display: 'grid', gap: 11 }}>
          <label className="field-label">Dish name<input autoFocus required className="field" placeholder="e.g. Kashmiri Kahwa" value={newMenuDraft.name} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, name: e.target.value })} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="field-label">Price (₹)<input required className="field" type="number" min="0" value={newMenuDraft.price} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, price: e.target.value })} /></label>
            <label className="field-label">Category<select className="field" value={newMenuDraft.category} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, category: e.target.value })}>{categories.map((entry) => <option key={entry}>{entry}</option>)}</select></label>
            <label className="field-label">Food type<select className="field" value={newMenuDraft.foodType} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, foodType: e.target.value })}><option value="veg">Veg</option><option value="non_veg">Non-veg</option><option value="egg">Egg</option><option value="jain">Jain</option></select></label>
            <label className="field-label">Station<select className="field" value={newMenuDraft.station} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, station: e.target.value })}><option value="tandoor">Tandoor</option><option value="curry">Curry</option><option value="biryani_rice">Biryani &amp; Rice</option><option value="chaat">Chaat</option><option value="bread">Bread</option><option value="dessert">Dessert</option><option value="beverage">Beverage</option></select></label>
          </div>
          <label className="field-label">Description<input className="field" placeholder="Short description for guests…" value={newMenuDraft.description} onChange={(e) => setNewMenuDraft({ ...newMenuDraft, description: e.target.value })} /></label>
        </div>}
        {section === 'tables' && <div style={{ display: 'grid', gap: 11 }}>
          <label className="field-label">Table number<input autoFocus required className="field" placeholder="T13" value={newTableDraft.number} onChange={(e) => setNewTableDraft({ ...newTableDraft, number: e.target.value })} /></label>
          <label className="field-label">Display name<input className="field" placeholder="Main Hall 13" value={newTableDraft.name} onChange={(e) => setNewTableDraft({ ...newTableDraft, name: e.target.value })} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="field-label">Zone<select className="field" value={newTableDraft.zone} onChange={(e) => setNewTableDraft({ ...newTableDraft, zone: e.target.value })}><option>Main Hall</option><option>Garden</option><option>Family Booth</option></select></label>
            <label className="field-label">Capacity<input className="field" type="number" min="1" value={newTableDraft.capacity} onChange={(e) => setNewTableDraft({ ...newTableDraft, capacity: e.target.value })} /></label>
          </div>
        </div>}
        {section === 'staff' && <div style={{ display: 'grid', gap: 11 }}>
          <label className="field-label">Full name<input autoFocus required className="field" placeholder="Full name" value={newStaffDraft.name} onChange={(e) => setNewStaffDraft({ ...newStaffDraft, name: e.target.value })} /></label>
          <label className="field-label">Work email<input required type="email" className="field" placeholder="name@rasoi.com" value={newStaffDraft.email} onChange={(e) => setNewStaffDraft({ ...newStaffDraft, email: e.target.value })} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="field-label">Role<select className="field" value={newStaffDraft.role} onChange={(e) => setNewStaffDraft({ ...newStaffDraft, role: e.target.value })}><option value="waiter">Waiter</option><option value="kitchen">Kitchen</option><option value="admin">Admin</option></select></label>
            <label className="field-label">Password (8+ chars)<input required minLength={8} type="password" className="field" placeholder="Min 8 characters" value={newStaffDraft.password} onChange={(e) => setNewStaffDraft({ ...newStaffDraft, password: e.target.value })} /></label>
          </div>
        </div>}
        {section === 'inventory' && <div style={{ display: 'grid', gap: 11 }}>
          <label className="field-label">Ingredient name<input autoFocus required className="field" placeholder="Cardamom" value={newInvDraft.name} onChange={(e) => setNewInvDraft({ ...newInvDraft, name: e.target.value })} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label className="field-label">Unit<select className="field" value={newInvDraft.unit} onChange={(e) => setNewInvDraft({ ...newInvDraft, unit: e.target.value })}><option value="kg">kg</option><option value="L">L</option><option value="g">g</option><option value="pcs">pcs</option></select></label>
            <label className="field-label">Initial stock<input className="field" type="number" min="0" step="0.1" value={newInvDraft.stock} onChange={(e) => setNewInvDraft({ ...newInvDraft, stock: e.target.value })} /></label>
            <label className="field-label">Reorder par level<input className="field" type="number" min="0" step="0.1" value={newInvDraft.reorderLevel} onChange={(e) => setNewInvDraft({ ...newInvDraft, reorderLevel: e.target.value })} /></label>
            <label className="field-label">Cost per unit (₹)<input className="field" type="number" min="0" value={newInvDraft.costPerUnit} onChange={(e) => setNewInvDraft({ ...newInvDraft, costPerUnit: e.target.value })} /></label>
          </div>
        </div>}
        <div className="modal-footer"><button type="button" className="btn btn-quiet" onClick={() => setDialog(false)}>Not now</button><button type="submit" disabled={savingNew} className="btn btn-primary">{savingNew ? 'Saving…' : `Add to ${section}`}</button></div>
      </form>
    </Modal>

    <Modal open={!!editingItem} onClose={() => setEditingItem(null)} ariaLabel="Edit menu item">
      {editingItem && <>
        <div className="eyebrow">Menu management</div><h2 className="serif" style={{ margin: '4px 0 15px', fontSize: 29 }}>Refine this dish.</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, padding: 10, border: '1px solid var(--line)', borderRadius: 12, background: 'var(--raised)' }}>
          <DishImage item={{ ...editingItem, name: itemDraft.name || editingItem.name, image: itemDraft.image || editingItem.image }} alt={itemDraft.name || editingItem.name} width={160} style={{ width: 68, height: 52, borderRadius: 9, flexShrink: 0 }} />
          <div style={{ fontSize: 10 }}><b style={{ fontSize: 12 }}>{itemDraft.name || editingItem.name}</b><div className="muted" style={{ marginTop: 2 }}>{itemDraft.category} · {formatINR(itemDraft.price || 0)}</div></div>
        </div>
        <label className="field-label">Dish name<input className="field" value={itemDraft.name} onChange={(e) => setItemDraft({ ...itemDraft, name: e.target.value })} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 11 }}>
          <label className="field-label">Price<input className="field" type="number" min="0.01" step="0.01" value={itemDraft.price} onChange={(e) => setItemDraft({ ...itemDraft, price: e.target.value })} /></label>
          <label className="field-label">Category<select className="field" value={itemDraft.category} onChange={(e) => setItemDraft({ ...itemDraft, category: e.target.value })}>{categories.map((entry) => <option key={entry}>{entry}</option>)}</select></label>
          <label className="field-label">Food type<select className="field" value={itemDraft.foodType} onChange={(e) => setItemDraft({ ...itemDraft, foodType: e.target.value })}><option value="veg">Veg</option><option value="non_veg">Non-veg</option><option value="egg">Egg</option><option value="jain">Jain</option></select></label>
          <label className="field-label">Prep time (min)<input className="field" type="number" min="1" value={itemDraft.prepTimeMin} onChange={(e) => setItemDraft({ ...itemDraft, prepTimeMin: e.target.value })} /></label>
        </div>
        <label className="field-label" style={{ marginTop: 11 }}>Description<input className="field" value={itemDraft.description} onChange={(e) => setItemDraft({ ...itemDraft, description: e.target.value })} /></label>
        <div className="modal-footer modal-footer--spread"><button className="btn btn-quiet" style={{ color: '#e27e89' }} onClick={async () => { try { if (!useMock) { await endpoints.menu.remove(editingItem.id); refreshMenu() } setItems((current) => current.filter((item) => item.id !== editingItem.id)); setEditingItem(null); toast.success('Menu item removed') } catch (error) { toast.error(error.message || 'Could not remove this dish.') } }}>Delete dish</button><div><button className="btn btn-quiet" onClick={() => setEditingItem(null)}>Cancel</button><button className="btn btn-primary" onClick={saveItem}>Save changes</button></div></div>
      </>}
    </Modal>

    <Modal open={categoryDialog} onClose={() => setCategoryDialog(false)} ariaLabel="Manage categories">
      <div className="eyebrow">Organize the menu</div><h2 className="serif" style={{ margin: '4px 0 14px', fontSize: 29 }}>Categories</h2>
      <div style={{ display: 'grid', gap: 8 }}>{categories.map((entry) => <div key={entry} className="panel-raised" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 12px', fontSize: 11 }}>{entry}<button className="btn btn-quiet" style={{ minHeight: 28, color: '#e27e89', fontSize: 9 }} onClick={() => removeCategory(entry)}>Remove</button></div>)}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}><input className="field" placeholder="Add a category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } }} /><button className="btn btn-primary" onClick={addCategory}><Plus size={13} /></button></div>
      <button className="btn btn-quiet" style={{ width: '100%', marginTop: 12 }} onClick={() => setCategoryDialog(false)}>Done</button>
    </Modal>

    <Modal open={!!editingStaff} onClose={() => setEditingStaff(null)} ariaLabel="Edit team member">
      {editingStaff && <>
        <div className="eyebrow">Team management</div><h2 className="serif" style={{ margin: '4px 0 15px', fontSize: 29 }}>Update team details.</h2>
        <label className="field-label">Name<input className="field" value={staffDraft.name} onChange={(e) => setStaffDraft({ ...staffDraft, name: e.target.value })} /></label>
        <label className="field-label" style={{ marginTop: 11 }}>Role<select className="field" value={staffDraft.role} onChange={(e) => setStaffDraft({ ...staffDraft, role: e.target.value })}>{['Admin', 'Waiter', 'Kitchen'].map((entry) => <option key={entry}>{entry}</option>)}</select></label>
        <div className={`modal-footer ${editingStaff.email !== currentUser?.email ? 'modal-footer--spread' : ''}`}>
          {editingStaff.email !== currentUser?.email && <button className="btn btn-quiet" style={{ color: '#e27e89' }} onClick={async () => {
            if (!window.confirm(`Remove ${editingStaff.name}?`)) return
            try {
              if (!useMock && editingStaff.id) await endpoints.staff.remove(editingStaff.id)
              setStaff((current) => current.filter((person) => person.email !== editingStaff.email))
              setEditingStaff(null)
              toast.success('Team member removed')
            } catch (error) {
              toast.error(error.message || 'Could not remove this account.')
            }
          }}>Delete</button>}
          <div><button className="btn btn-quiet" onClick={() => setEditingStaff(null)}>Cancel</button><button className="btn btn-primary" onClick={saveStaff}>Save changes</button></div>
        </div>
      </>}
    </Modal>

    <Modal open={editingTable} onClose={() => setEditingTable(false)} ariaLabel="Edit table">
      <div className="eyebrow">Table &amp; QR management</div><h2 className="serif" style={{ margin: '4px 0 15px', fontSize: 29 }}>Update table details.</h2>
      <label className="field-label">Table number<input className="field" value={tableDraft.name} onChange={(e) => setTableDraft({ ...tableDraft, name: e.target.value })} /></label>
      <label className="field-label" style={{ marginTop: 11 }}>Display name<input className="field" value={tableDraft.label} onChange={(e) => setTableDraft({ ...tableDraft, label: e.target.value })} /></label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 11 }}>
        <label className="field-label">Zone<select className="field" value={tableDraft.zone} onChange={(e) => setTableDraft({ ...tableDraft, zone: e.target.value })}><option>Main Hall</option><option>Garden</option><option>Family Booth</option></select></label>
        <label className="field-label">Seats<input className="field" type="number" min="1" value={tableDraft.seats} onChange={(e) => setTableDraft({ ...tableDraft, seats: e.target.value })} /></label>
      </div>
      <div className="modal-footer"><button className="btn btn-quiet" onClick={() => setEditingTable(false)}>Cancel</button><button className="btn btn-primary" onClick={saveTable}>Save changes</button></div>
    </Modal>

    <Modal open={!!movementModal} onClose={() => setMovementModal(null)} ariaLabel="Adjust stock">
      {movementModal && <form onSubmit={submitMovement}>
        <div className="eyebrow">Inventory movement</div>
        <h2 className="serif" style={{ margin: '4px 0 14px', fontSize: 29 }}>{movementModal.name}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="field-label">Type<select className="field" value={movementDraft.type} onChange={(e) => setMovementDraft({ ...movementDraft, type: e.target.value })}><option value="in">Stock in (+)</option><option value="out">Stock out (-)</option></select></label>
          <label className="field-label">Quantity ({movementModal.unit})<input className="field" type="number" min="0.1" step="0.1" value={movementDraft.qty} onChange={(e) => setMovementDraft({ ...movementDraft, qty: e.target.value })} /></label>
        </div>
        <label className="field-label" style={{ marginTop: 11 }}>Reason<input className="field" value={movementDraft.reason} onChange={(e) => setMovementDraft({ ...movementDraft, reason: e.target.value })} /></label>
        <div className="modal-footer"><button type="button" className="btn btn-quiet" onClick={() => setMovementModal(null)}>Cancel</button><button type="submit" className="btn btn-primary">Record movement</button></div>
      </form>}
    </Modal>

    <Modal open={movementsLogOpen} onClose={() => setMovementsLogOpen(false)} ariaLabel="Stock movement log">
      <div className="eyebrow">Inventory history</div>
      <h2 className="serif" style={{ margin: '4px 0 14px', fontSize: 29 }}>Stock movements</h2>
      <div style={{ maxHeight: '55vh', overflowY: 'auto' }}>
        {movementsList.length ? movementsList.map((m) => <div key={m._id} className="panel-raised" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginBottom: 8, fontSize: 11 }}>
          <div><b>{m.item?.name || 'Ingredient'}</b><div className="muted" style={{ fontSize: 9 }}>{m.reason} · {m.by?.name || 'Admin'}</div></div>
          <span className={`badge ${m.type === 'in' ? 'green' : 'red'}`}>{m.type === 'in' ? '+' : '-'}{m.qty} {m.item?.unit || ''}</span>
        </div>) : <div className="muted" style={{ padding: 24, textAlign: 'center', fontSize: 11 }}>No stock movements recorded yet.</div>}
      </div>
      <div className="modal-footer"><button className="btn btn-quiet" onClick={() => setMovementsLogOpen(false)}>Close</button></div>
    </Modal>
  </>
}

export default function AdminPage() {
  const path = useLocation().pathname.split('/')[2] || ''
  const valid = ['menu', 'tables', 'reservations', 'staff', 'inventory', 'reports']
  const section = valid.includes(path) ? path : 'overview'
  const title = section === 'overview' ? 'Overview' : ({ menu: 'Menu', tables: 'Tables', reservations: 'Reservations', staff: 'Staff', inventory: 'Inventory', reports: 'Reports' })[section]
  if (section === 'reservations') return <AdminReservations />
  return <DashboardLayout role="admin" title={title} subtitle="Rasoi Royale · DineFlow"><div className={section === 'overview' ? '' : 'admin-module'}>{section === 'overview' ? <DashboardOverview /> : <AdminModule section={section} />}</div></DashboardLayout>
}
