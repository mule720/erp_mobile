import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, Modal, Platform, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { gql } from '../api/graphql';
import { useAuth } from '../store/AuthContext';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import PosShiftBar from '../components/PosShiftBar';
import { useRole } from '../store/RoleContext';
import { matchCode, suggest } from '../lib/productCode';
import { productByCode, setProductBarcode } from '../api/aiApi';
import { getCompanyProfile, companyLines, CompanyProfile } from '../api/company';
import { netState, subscribeNet } from '../offline/net';
import { addSale, newId, pendingSales, removeSale, sendNow, soldNotSent, subscribeOutbox, PendingSale } from '../offline/outbox';

const NAVY = '#2563EB';
const GOLD = '#0EA5E9';
const GREEN = '#16A34A';

const fmt = (n: any) => new Intl.NumberFormat('en-ZM', { style: 'currency', currency: 'ZMW', maximumFractionDigits: 2 }).format(Number(n ?? 0));

interface Product { id: string; name: string; sku: string; barcode?: string; unitPrice: number; stockLevel: number | null; category: string; kind?: string; unitCost?: number; }
interface CartItem { product: Product; qty: number; price: number; }

export default function POSScreen() {
  const { tenant, user } = useAuth();
  const tenantId = tenant?.id || '';
  const userId = user?.id || '';
  const [vatRate, setVatRate] = useState(0.16);   // the business's own rate, saved on the phone for offline use
  const [unsent, setUnsent] = useState<PendingSale[]>([]);
  const role = useRole();
  // the company's logo, name, address, contact and TPIN at the top of the receipt, as on the web
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  useEffect(() => { getCompanyProfile(tenantId).then(setCompany); }, [tenantId]);

  const [products, setProducts] = useState<Product[]>([]);
  const [filtered, setFiltered] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCart, setShowCart] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [payMethod, setPayMethod] = useState('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [reference, setReference] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [lastReceipt, setLastReceipt] = useState<any>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [unknownCode, setUnknownCode] = useState<string | null>(null);   // a scanned code no product has yet
  const [pickText, setPickText] = useState('');

  const load = useCallback(async () => {
    try {
      // The same list the web till uses: what can be sold NOW. A made-to-order item (tea, coffee, a pie) is counted from its ingredients
      // and from the extras each sale uses up (cup, lid, straw, box); things that cannot be sold are not offered.
      let prods: Product[];
      try {
        const c = await gql<any>(`query($t:UUID!,$b:UUID){ posCatalogue(tenantId:$t, branchId:$b, limit:500) }`, { t: tenantId, b: role.branchId || null });
        prods = (c?.posCatalogue || []).map((p: any) => ({
          id: p.id, name: p.name, sku: p.sku || '', barcode: p.barcode || undefined, unitPrice: Number(p.sellingPrice || 0),
          stockLevel: p.available ?? null, category: p.category || '', kind: p.kind, unitCost: p.unitCost,
        }));
      } catch {
        const d = await gql<any>(`{ supplyChainProducts }`);
        prods = (d?.supplyChainProducts || [])
          .filter((p: any) => p.is_active !== false && p.isActive !== false)
          .map((p: any) => ({
            id: p.id, name: p.name, sku: p.sku || '', barcode: p.barcode || undefined,
            unitPrice: p.unit_price ?? p.unitPrice ?? p.price ?? 0, stockLevel: p.stock ?? p.stock_level ?? p.stockLevel ?? null, category: p.category || '',
          }));
      }
      setProducts(prods); setFiltered(prods.filter(p => p.stockLevel === null || p.stockLevel > 0));
    } catch {} finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!tenantId) return;
    gql<any>(`query($t:UUID!){ posSettings(tenantId:$t) }`, { t: tenantId })
      .then(d => { const r = Number(d?.posSettings?.vatRate); if (Number.isFinite(r) && r >= 0 && r < 1) setVatRate(r); })
      .catch(() => {});   // an older server, or offline with nothing saved yet: the standard rate
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId || !userId) return;
    // how many were waiting when we last looked, so that one leaving the list (sent) refreshes the stock figures
    let count = 0;
    pendingSales({ tenantId, userId }).then(list => { count = Math.max(count, list.length); setUnsent(list); }).catch(() => {});
    return subscribeOutbox(() => {
      pendingSales({ tenantId, userId }).then(list => {
        setUnsent(list);
        if (count > list.length && netState().online) load();   // sales went through: fetch the new stock figures
        count = list.length;
      }).catch(() => {});
    });
  }, [tenantId, userId, load]);

  // back online: fresh prices and stock
  useEffect(() => { let was = netState().online; return subscribeNet(n => { if (n.online && !was) load(); was = n.online; }); }, [load]);

  // what is left once the sales still on this phone are counted
  const reserved = soldNotSent(unsent);
  const left = (p: Product) => (p.stockLevel === null ? null : p.stockLevel - (reserved[p.id] || 0));

  const categories = ['All', ...Array.from(new Set(products.map(p => p.category).filter(Boolean)))];

  useEffect(() => {
    let list = products.filter(p => p.stockLevel === null || (left(p) as number) > 0);      // used-up items are not offered, as on the web
    if (activeCategory !== 'All') list = list.filter(p => p.category === activeCategory);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q) || p.barcode?.toLowerCase().includes(q));
    }
    setFiltered(list);
  }, [search, activeCategory, products, unsent]);

  const addToCart = (product: Product) => {
    setCart(c => {
      const existing = c.find(i => i.product.id === product.id);
      if (existing) return c.map(i => i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i);
      return [...c, { product, qty: 1, price: product.unitPrice }];
    });
  };

  // Every active product is already loaded client-side (see load(), no
  // server pagination for POS), so a scan just needs to find the match
  // already in memory - no extra round-trip like the web version needs.
  const handleBarcodeScanned = useCallback(async (code: string) => {
    setShowScanner(false);
    const trimmed = code.trim();
    // barcode, SKU, our own label code, id or exact name: no AI involved
    let match = matchCode(products, trimmed);
    if (!match) {
      // the list on screen may be out of date: ask the server before giving up
      try {
        const found = await productByCode(tenantId, trimmed);
        if (found) match = products.find(p => p.id === found.id) || null;
      } catch { /* offline: fall through */ }
    }
    if (match) { addToCart(match); return; }
    // not known yet: let the cashier pick the product, and remember the code against it
    setPickText('');
    setUnknownCode(trimmed);
  }, [products, tenantId]);

  const addScanned = async (product: Product, remember: boolean) => {
    const code = unknownCode;
    setUnknownCode(null);
    addToCart(product);
    if (remember && code) {
      try {
        await setProductBarcode(tenantId, product.id, code);
        setProducts(ps => ps.map(p => (p.id === product.id ? { ...p, barcode: code } : p)));
        Alert.alert('Code remembered', `Next time this code is scanned it will add ${product.name}.`);
      } catch (e: any) { Alert.alert('Added to the cart, but the code was not saved', e?.message); }
    }
  };

  const removeFromCart = (productId: string) => setCart(c => c.filter(i => i.product.id !== productId));
  const updateQty = (productId: string, qty: number) => {
    if (qty <= 0) { removeFromCart(productId); return; }
    setCart(c => c.map(i => i.product.id === productId ? { ...i, qty } : i));
  };

  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const tax = Math.round((subtotal * vatRate + Number.EPSILON) * 100) / 100;
  const total = Math.round((subtotal + tax + Number.EPSILON) * 100) / 100;
  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const change = payMethod === 'cash' && cashReceived ? parseFloat(cashReceived) - total : 0;

  // Cash, online or off: kept on the phone first, then sent. The server records it once, all or nothing.
  const sellForCash = async () => {
    const owner = { tenantId, userId };
    const sale: PendingSale = {
      clientId: newId(), soldAt: new Date().toISOString(), status: 'waiting', total: total.toFixed(2),
      lines: cart.map(i => ({ productId: i.product.id, description: i.product.name, quantity: i.qty, unitPrice: i.price, taxRate: vatRate })),
    };
    await addSale(owner, sale);
    const receipt = { items: [...cart], subtotal, tax, total, method: 'cash', change };
    const done = () => { setCart([]); setShowPayment(false); setCashReceived(''); setReference(''); };
    // known to be offline: do not keep the customer waiting for a request that cannot get through
    const result = netState().online ? await sendNow(owner, sale.clientId) : { state: 'waiting' as const };
    if (result.state === 'attention') {
      // Refused while the customer is still here: nothing was recorded, so fix it now.
      await removeSale(owner, sale.clientId);
      Alert.alert('Sale not recorded', result.error || 'The server refused this sale.');
      return;
    }
    setLastReceipt(result.state === 'sent'
      ? { ...receipt, receiptNumber: ('invoiceNumber' in result && result.invoiceNumber) || 'Cash sale' }
      : { ...receipt, receiptNumber: `Phone ref ${sale.clientId.slice(0, 8).toUpperCase()}`, notSent: true });
    done();
  };

  const processPayment = async () => {
    if (cart.length === 0) { Alert.alert('Empty Cart', 'Add items before processing payment'); return; }
    if (payMethod === 'cash' && parseFloat(cashReceived || '0') < total) {
      Alert.alert('Insufficient', 'Cash received is less than total'); return;
    }
    setProcessing(true);
    if (payMethod === 'cash') {
      try { await sellForCash(); }
      catch (e: any) { Alert.alert('The sale was not saved', e?.message); }
      finally { setProcessing(false); }
      return;
    }
    if (!netState().online) {
      setProcessing(false);
      Alert.alert("You're offline", 'Card and mobile money need internet. Take cash, or wait for the connection.');
      return;
    }
    try {
      const today = new Date().toISOString().slice(0, 10);
      // productId is what makes posting the sale take the item (or a made item's ingredients and extras) out of stock and book the cost
      const lines = JSON.stringify(cart.map(i => ({
        productId: i.product.id,
        description: i.product.name,
        quantity: i.qty,
        unitPrice: i.price,
        taxRate: vatRate,
      })));
      // 1. Create invoice
      const inv = await gql<any>(
        `mutation($t:UUID!,$input:SalesInvoiceInput!){createSalesInvoice(tenantId:$t,input:$input){ok error invoice{id invoiceNumber}}}`,
        { t: tenantId, input: { customerName: 'Walk-in Customer', invoiceDate: today, dueDate: today, currency: 'ZMW', lines } }
      );
      const invoiceResult = inv?.createSalesInvoice;
      if (!invoiceResult?.ok) throw new Error(invoiceResult?.error || 'Failed to create invoice');
      const invoiceId = invoiceResult.invoice?.id;
      const invoiceNumber = invoiceResult.invoice?.invoiceNumber || 'POS-SALE';
      // 2. Post invoice
      // The sale must be posted (revenue, VAT, stock and cost of sales) BEFORE the money is recorded; if posting fails, stop here
      const posted = await gql<any>(`mutation($id:UUID!,$m:String!){postSalesInvoice(invoiceId:$id,paymentMode:$m){ok error}}`, { id: invoiceId, m: payMethod });
      if (!posted?.postSalesInvoice?.ok) throw new Error(posted?.postSalesInvoice?.error || 'The sale could not be posted. Nothing was charged.');
      // 3. Record payment
      const paid = await gql<any>(
        `mutation($id:UUID!,$a:Decimal!,$m:String!,$r:String){recordCashSaleReceipt(invoiceId:$id,amount:$a,paymentMethod:$m,reference:$r){ok error}}`,
        { id: invoiceId, a: total.toFixed(2), m: payMethod, r: reference || undefined }
      );
      if (!paid?.recordCashSaleReceipt?.ok) throw new Error(paid?.recordCashSaleReceipt?.error || 'The payment could not be recorded.');
      setLastReceipt({ receiptNumber: invoiceNumber, items: [...cart], subtotal, tax, total, method: payMethod, change });
      setCart([]); setShowPayment(false); setCashReceived(''); setReference('');
    } catch (e: any) { Alert.alert('Error', e.message); } finally { setProcessing(false); }
  };

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={NAVY} /></View>;

  // Receipt screen
  if (lastReceipt) {
    return (
      <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
        <View style={s.receiptCard}>
          <View style={s.receiptHeader}>
            <Text style={s.receiptTick}>✓</Text>
            <Text style={s.receiptTitle}>{lastReceipt.notSent ? 'Saved on this phone' : 'Payment Successful'}</Text>
            <Text style={s.receiptNum}>{lastReceipt.receiptNumber}</Text>
            {lastReceipt.notSent && <Text style={s.receiptNum}>Not yet in your books. It will be sent when the connection returns.</Text>}
          </View>
          <View style={s.receiptBody}>
            {company && (company.name || company.logo) && (
              <View style={s.coBlock}>
                {!!company.logo && <Image source={{ uri: company.logo }} style={s.coLogo} resizeMode="contain" />}
                <Text style={s.coName}>{company.name}</Text>
                {companyLines(company).map((l, i) => <Text key={i} style={s.coLine}>{l}</Text>)}
              </View>
            )}
            {lastReceipt.items.map((item: CartItem) => (
              <View key={item.product.id} style={s.receiptRow}>
                <Text style={s.receiptItem}>{item.product.name} × {item.qty}</Text>
                <Text style={s.receiptAmt}>{fmt(item.price * item.qty)}</Text>
              </View>
            ))}
            <View style={s.divider} />
            <View style={s.receiptRow}><Text style={s.receiptLabel}>Subtotal</Text><Text style={s.receiptAmt}>{fmt(lastReceipt.subtotal)}</Text></View>
            <View style={s.receiptRow}><Text style={s.receiptLabel}>VAT ({+(vatRate * 100).toFixed(2)}%)</Text><Text style={s.receiptAmt}>{fmt(lastReceipt.tax)}</Text></View>
            <View style={[s.receiptRow, { marginTop: 4 }]}><Text style={s.receiptTotal}>TOTAL</Text><Text style={s.receiptTotal}>{fmt(lastReceipt.total)}</Text></View>
            {lastReceipt.method === 'cash' && lastReceipt.change > 0 && (
              <View style={s.receiptRow}><Text style={[s.receiptLabel, { color: GREEN }]}>Change</Text><Text style={[s.receiptAmt, { color: GREEN }]}>{fmt(lastReceipt.change)}</Text></View>
            )}
          </View>
        </View>
        <TouchableOpacity style={s.newSaleBtn} onPress={() => setLastReceipt(null)}>
          <Text style={s.newSaleTxt}>New Sale</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
      <PosShiftBar />
      {/* Search Bar */}
      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search products…"
          placeholderTextColor="#94A3B8"
        />
        {/* expo-camera has no barcode-scanning support on web - hide the
            entry point there rather than open a scanner that can never
            detect anything (web POS scanning lives in erp_frontend). */}
        {Platform.OS !== 'web' && (
          <TouchableOpacity style={s.scanBtn} onPress={() => setShowScanner(true)}>
            <Ionicons name="scan-outline" size={20} color="#fff" />
          </TouchableOpacity>
        )}
        {cart.length > 0 && (
          <TouchableOpacity style={s.cartBtn} onPress={() => setShowCart(true)}>
            <Text style={s.cartBtnTxt}>Cart ({cartCount})</Text>
            <Text style={s.cartBtnAmt}>{fmt(total)}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Category chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
        {categories.map(cat => (
          <TouchableOpacity key={cat} style={[s.catChip, activeCategory === cat && s.catChipActive]} onPress={() => setActiveCategory(cat)} activeOpacity={0.7}>
            <Text style={[s.catChipTxt, activeCategory === cat && s.catChipTxtActive]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Product Grid */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.grid}>
        {filtered.length === 0 ? (
          <Text style={s.empty}>No products found</Text>
        ) : filtered.map(p => {
          const inCart = cart.find(i => i.product.id === p.id);
          const remaining = left(p);
          const outOfStock = remaining !== null && remaining <= 0;
          return (
            <TouchableOpacity
              key={p.id}
              style={[s.productCard, outOfStock && s.productCardDisabled]}
              onPress={() => !outOfStock && addToCart(p)}
              activeOpacity={outOfStock ? 1 : 0.7}
            >
              <View style={s.productIcon}>
                <Text style={s.productIconTxt}>{p.name?.[0]?.toUpperCase()}</Text>
              </View>
              <Text style={s.productName} numberOfLines={2}>{p.name}</Text>
              <Text style={s.productPrice}>{fmt(p.unitPrice)}</Text>
              {p.stockLevel != null && (
                <Text style={[s.productStock, (remaining as number) <= 5 && { color: '#DC2626' }]}>
                  {outOfStock ? 'Out of stock' : p.kind === 'made' ? `Can make: ${remaining}` : `Stock: ${remaining}`}
                </Text>
              )}
              {inCart && (
                <View style={s.inCartBadge}>
                  <Text style={s.inCartTxt}>{inCart.qty}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Cart Modal */}
      <Modal visible={showCart} animationType="slide" onRequestClose={() => setShowCart(false)}>
        <View style={s.cartHeader}>
          <Text style={s.cartTitle}>Cart</Text>
          <TouchableOpacity onPress={() => setShowCart(false)}><Text style={s.cartClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9' }}>
          {cart.map((item, i) => (
            <View key={item.product.id} style={[s.cartItem, i > 0 && { marginTop: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.cartItemName}>{item.product.name}</Text>
                <Text style={s.cartItemPrice}>{fmt(item.price)} each</Text>
              </View>
              <View style={s.qtyRow}>
                <TouchableOpacity style={s.qtyBtn} onPress={() => updateQty(item.product.id, item.qty - 1)}><Text style={s.qtyBtnTxt}>−</Text></TouchableOpacity>
                <Text style={s.qtyTxt}>{item.qty}</Text>
                <TouchableOpacity style={s.qtyBtn} onPress={() => updateQty(item.product.id, item.qty + 1)}><Text style={s.qtyBtnTxt}>+</Text></TouchableOpacity>
              </View>
              <Text style={s.cartItemTotal}>{fmt(item.price * item.qty)}</Text>
            </View>
          ))}
          {cart.length > 0 && (
            <View style={s.summaryCard}>
              <View style={s.summaryRow}><Text style={s.summaryLabel}>Subtotal</Text><Text style={s.summaryAmt}>{fmt(subtotal)}</Text></View>
              <View style={s.summaryRow}><Text style={s.summaryLabel}>VAT ({+(vatRate * 100).toFixed(2)}%)</Text><Text style={s.summaryAmt}>{fmt(tax)}</Text></View>
              <View style={[s.summaryRow, s.totalRow]}><Text style={s.totalLabel}>Total</Text><Text style={s.totalAmt}>{fmt(total)}</Text></View>
            </View>
          )}
        </ScrollView>
        {cart.length > 0 && (
          <View style={s.checkoutBar}>
            <TouchableOpacity style={s.clearBtn} onPress={() => { setCart([]); setShowCart(false); }}>
              <Text style={s.clearBtnTxt}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.checkoutBtn} onPress={() => { setShowCart(false); setShowPayment(true); }}>
              <Text style={s.checkoutBtnTxt}>Pay {fmt(total)}</Text>
            </TouchableOpacity>
          </View>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal visible={showPayment} animationType="slide" onRequestClose={() => setShowPayment(false)}>
        <View style={s.cartHeader}>
          <Text style={s.cartTitle}>Payment</Text>
          <TouchableOpacity onPress={() => setShowPayment(false)}><Text style={s.cartClose}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: '#F1F5F9', padding: 16 }}>
          <View style={s.payTotal}><Text style={s.payTotalLabel}>Total Due</Text><Text style={s.payTotalAmt}>{fmt(total)}</Text></View>

          <Text style={s.paySection}>Payment Method</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
            {[{ label: 'Cash', value: 'cash' }, { label: 'Card', value: 'card' }, { label: 'Mobile Money', value: 'mobile_money' }].map(m => (
              <TouchableOpacity key={m.value} style={[s.methodBtn, payMethod === m.value && s.methodBtnActive]} onPress={() => setPayMethod(m.value)}>
                <Text style={[s.methodTxt, payMethod === m.value && s.methodTxtActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {payMethod === 'cash' && (
            <>
              <Text style={s.paySection}>Cash Received</Text>
              <TextInput
                style={s.payInput}
                value={cashReceived}
                onChangeText={setCashReceived}
                placeholder="0.00"
                keyboardType="decimal-pad"
                placeholderTextColor="#94A3B8"
              />
              {parseFloat(cashReceived || '0') >= total && (
                <View style={s.changeBox}>
                  <Text style={s.changeLabel}>Change</Text>
                  <Text style={s.changeAmt}>{fmt(change)}</Text>
                </View>
              )}
            </>
          )}

          {payMethod !== 'cash' && (
            <>
              <Text style={s.paySection}>Reference / Transaction ID</Text>
              <TextInput style={s.payInput} value={reference} onChangeText={setReference} placeholder="Transaction reference" placeholderTextColor="#94A3B8" />
            </>
          )}
        </ScrollView>
        <View style={{ padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
          <TouchableOpacity style={[s.processBtn, processing && { opacity: 0.5 }]} onPress={processPayment} disabled={processing}>
            <Text style={s.processBtnTxt}>{processing ? 'Processing…' : `Confirm Payment · ${fmt(total)}`}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Floating cart button when cart has items and cart modal is not open */}
      {cart.length > 0 && !showCart && !showPayment && (
        <TouchableOpacity style={s.floatingCart} onPress={() => setShowCart(true)} activeOpacity={0.9}>
          <Text style={s.floatingCartCount}>{cartCount}</Text>
          <Text style={s.floatingCartTxt}>View Cart</Text>
          <Text style={s.floatingCartAmt}>{fmt(total)}</Text>
        </TouchableOpacity>
      )}

      <Modal visible={unknownCode !== null} animationType="slide" onRequestClose={() => setUnknownCode(null)}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={s.unkHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.unkTitle}>No product has this code yet</Text>
              <Text style={s.unkCode}>{unknownCode}</Text>
            </View>
            <TouchableOpacity onPress={() => setUnknownCode(null)}><Ionicons name="close" size={24} color="#0F172A" /></TouchableOpacity>
          </View>
          <Text style={s.unkHelp}>Pick the product it is. Choose "Add and remember" and the next scan of this pack finds it at once.</Text>
          <TextInput style={[s.searchInput, { margin: 12 }]} value={pickText} onChangeText={setPickText} placeholder="Type part of the product name" placeholderTextColor="#94A3B8" />
          <ScrollView keyboardShouldPersistTaps="handled">
            {suggest(products, pickText, 12).map(p => (
              <View key={p.id} style={s.unkRow}>
                <View style={{ flex: 1 }}><Text style={s.unkName}>{p.name}</Text><Text style={s.unkSub}>{fmt(p.unitPrice)}{p.sku ? `  ·  ${p.sku}` : ''}</Text></View>
                <TouchableOpacity style={s.unkBtnGhost} onPress={() => addScanned(p, false)}><Text style={s.unkBtnGhostTxt}>Add</Text></TouchableOpacity>
                <TouchableOpacity style={s.unkBtn} onPress={() => addScanned(p, true)}><Text style={s.unkBtnTxt}>Add and remember</Text></TouchableOpacity>
              </View>
            ))}
            {pickText.trim().length > 0 && suggest(products, pickText, 12).length === 0 && <Text style={s.empty}>No product matches that.</Text>}
          </ScrollView>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={showScanner}
        onClose={() => setShowScanner(false)}
        onScanned={handleBarcodeScanned}
      />
    </View>
  );
}

const s = StyleSheet.create({
  unkHead: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingTop: Platform.OS === 'ios' ? 52 : 20, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  unkTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  unkCode: { fontSize: 13, color: '#64748B', marginTop: 2 },
  unkHelp: { fontSize: 13, color: '#334155', padding: 14, paddingBottom: 0, lineHeight: 19 },
  unkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  unkName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  unkSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  unkBtnGhost: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1' },
  unkBtnGhostTxt: { fontSize: 12, fontWeight: '700', color: '#334155' },
  unkBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, backgroundColor: NAVY },
  unkBtnTxt: { fontSize: 12, fontWeight: '700', color: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: '#94A3B8', textAlign: 'center', padding: 40, fontSize: 14 },

  searchBar: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  searchInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#0F172A' },
  scanBtn: { width: 42, height: 42, borderRadius: 10, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  cartBtn: { backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  cartBtnTxt: { color: '#fff', fontSize: 12, fontWeight: '600' },
  cartBtnAmt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },

  catScroll: { maxHeight: 48, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  catChip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: '#CBD5E1', justifyContent: 'center', alignSelf: 'center' },
  catChipActive: { backgroundColor: NAVY, borderColor: NAVY },
  catChipTxt: { fontSize: 13, color: '#334155', fontWeight: '500' },
  catChipTxtActive: { color: '#fff', fontWeight: '700' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 8 },
  productCard: { width: '47%', backgroundColor: '#fff', borderRadius: 12, padding: 14, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  productCardDisabled: { opacity: 0.5 },
  productIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF2FF', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  productIconTxt: { fontSize: 18, fontWeight: '700', color: '#4F46E5' },
  productName: { fontSize: 13, fontWeight: '600', color: '#0F172A', marginBottom: 4 },
  productPrice: { fontSize: 15, fontWeight: '800', color: NAVY },
  productStock: { fontSize: 11, color: '#64748B', marginTop: 3 },
  inCartBadge: { position: 'absolute', top: 8, right: 8, width: 22, height: 22, borderRadius: 11, backgroundColor: GOLD, justifyContent: 'center', alignItems: 'center' },
  inCartTxt: { fontSize: 11, fontWeight: '800', color: '#fff' },

  cartHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', backgroundColor: '#fff' },
  cartTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: NAVY },
  cartClose: { fontSize: 20, color: '#64748B', padding: 4 },

  cartItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginHorizontal: 16 },
  cartItemName: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  cartItemPrice: { fontSize: 12, color: '#64748B', marginTop: 2 },
  cartItemTotal: { fontSize: 14, fontWeight: '700', color: NAVY, marginLeft: 10 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#CBD5E1', justifyContent: 'center', alignItems: 'center' },
  qtyBtnTxt: { fontSize: 18, color: NAVY, lineHeight: 22 },
  qtyTxt: { fontSize: 16, fontWeight: '700', color: '#0F172A', minWidth: 20, textAlign: 'center' },

  summaryCard: { backgroundColor: '#fff', borderRadius: 12, marginHorizontal: 16, marginTop: 16, padding: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  summaryLabel: { fontSize: 14, color: '#64748B' },
  summaryAmt: { fontSize: 14, color: '#0F172A', fontWeight: '600' },
  totalRow: { borderTopWidth: 1, borderTopColor: '#E2E8F0', marginTop: 6, paddingTop: 12 },
  totalLabel: { fontSize: 16, fontWeight: '800', color: NAVY },
  totalAmt: { fontSize: 18, fontWeight: '900', color: NAVY },

  checkoutBar: { flexDirection: 'row', padding: 16, gap: 12, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  clearBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  clearBtnTxt: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  checkoutBtn: { flex: 1, backgroundColor: NAVY, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  checkoutBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },

  payTotal: { backgroundColor: NAVY, borderRadius: 16, padding: 20, alignItems: 'center', marginBottom: 20 },
  payTotalLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
  payTotalAmt: { color: '#fff', fontSize: 32, fontWeight: '900', marginTop: 4 },
  paySection: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 10 },
  payInput: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, fontWeight: '700', color: '#0F172A', borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 16 },
  methodBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  methodBtnActive: { backgroundColor: NAVY, borderColor: NAVY },
  methodTxt: { fontSize: 13, color: '#334155', fontWeight: '600' },
  methodTxtActive: { color: '#fff' },
  changeBox: { backgroundColor: '#DCFCE7', borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  changeLabel: { fontSize: 15, fontWeight: '700', color: GREEN },
  changeAmt: { fontSize: 22, fontWeight: '900', color: GREEN },

  processBtn: { backgroundColor: GREEN, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  processBtnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },

  floatingCart: { position: 'absolute', bottom: 20, left: 16, right: 16, backgroundColor: NAVY, borderRadius: 16, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, elevation: 10 },
  floatingCartCount: { backgroundColor: GOLD, borderRadius: 12, width: 26, height: 26, textAlign: 'center', lineHeight: 26, fontSize: 13, fontWeight: '800', color: '#fff', marginRight: 10 },
  floatingCartTxt: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
  floatingCartAmt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },

  receiptCard: { backgroundColor: '#fff', borderRadius: 20, margin: 16, marginTop: 32, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  coBlock: { alignItems: 'center', paddingBottom: 12, marginBottom: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  coLogo: { width: 120, height: 48, marginBottom: 6 },
  coName: { fontSize: 15, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  coLine: { fontSize: 11, color: '#64748B', textAlign: 'center', marginTop: 1 },
  receiptHeader: { backgroundColor: GREEN, padding: 28, alignItems: 'center' },
  receiptTick: { fontSize: 36, color: '#fff' },
  receiptTitle: { fontSize: 18, fontWeight: '700', color: '#fff', marginTop: 8 },
  receiptNum: { fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  receiptBody: { padding: 20 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  receiptItem: { fontSize: 13, color: '#334155' },
  receiptLabel: { fontSize: 13, color: '#64748B' },
  receiptAmt: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  receiptTotal: { fontSize: 16, fontWeight: '800', color: NAVY },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 10 },
  newSaleBtn: { backgroundColor: NAVY, borderRadius: 14, margin: 16, paddingVertical: 16, alignItems: 'center' },
  newSaleTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
