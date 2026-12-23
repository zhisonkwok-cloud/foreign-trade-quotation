import { FileDown, Printer } from 'lucide-react';
import companyLogo from '../assets/company-logo.png';
import {
  invoiceCopy,
  localeByLanguage,
  paymentTermTranslations,
  quoteDocumentTitles,
  quoteLanguages,
} from '../data/i18n';
import type { Customer, Quote, QuoteLanguage } from '../types';
import { lineAmount, subtotal, total } from '../utils/calculations';
import { quoteLineDescription } from '../utils/quoteLineDescription';
import { StoredMediaImage } from './StoredMediaImage';

interface PiPreviewProps {
  quote: Quote;
  customer: Customer;
  language: QuoteLanguage;
  onLanguageChange: (language: QuoteLanguage) => void;
  onPrint: () => void;
}

const documentCopy: Record<
  QuoteLanguage,
  {
    quoteNo: string;
    currency: string;
    tradeTerm: string;
    seller: string;
    buyer: string;
    company: string;
    customer: string;
    contact: string;
    emailTel: string;
    address: string;
    productDetails: string;
    item: string;
    productImage: string;
    unit: string;
    validUntil: string;
    productionLeadTime: string;
    quotationCondition: string;
    quotationTerms: string;
    paymentDetails: string;
    bankAddress: string;
    notes: string;
  }
> = {
  en: {
    quoteNo: 'Quote No.',
    currency: 'Currency',
    tradeTerm: 'Trade Term',
    seller: 'Seller',
    buyer: 'Buyer',
    company: 'Company',
    customer: 'Customer',
    contact: 'Contact',
    emailTel: 'Email / Tel',
    address: 'Address',
    productDetails: 'Product Details',
    item: 'Item',
    productImage: 'Product Image',
    unit: 'Unit',
    validUntil: 'Validity',
    productionLeadTime: 'Production Lead Time',
    quotationCondition: 'Quotation Condition',
    quotationTerms: 'Quotation Terms',
    paymentDetails: 'Payment Details',
    bankAddress: 'Bank Address',
    notes: 'Notes',
  },
  es: {
    quoteNo: 'No. de cotizacion',
    currency: 'Moneda',
    tradeTerm: 'Incoterm',
    seller: 'Vendedor',
    buyer: 'Comprador',
    company: 'Empresa',
    customer: 'Cliente',
    contact: 'Contacto',
    emailTel: 'Correo / Tel.',
    address: 'Direccion',
    productDetails: 'Detalles del producto',
    item: 'No.',
    productImage: 'Imagen',
    unit: 'Unidad',
    validUntil: 'Validez',
    productionLeadTime: 'Plazo de produccion',
    quotationCondition: 'Condiciones de la cotizacion',
    quotationTerms: 'Condiciones de la cotizacion',
    paymentDetails: 'Datos de pago',
    bankAddress: 'Direccion bancaria',
    notes: 'Notas',
  },
  fr: {
    quoteNo: 'No. de devis',
    currency: 'Devise',
    tradeTerm: 'Incoterm',
    seller: 'Vendeur',
    buyer: 'Acheteur',
    company: 'Societe',
    customer: 'Client',
    contact: 'Contact',
    emailTel: 'E-mail / Tel.',
    address: 'Adresse',
    productDetails: 'Details des produits',
    item: 'No.',
    productImage: 'Image',
    unit: 'Unite',
    validUntil: 'Validite',
    productionLeadTime: 'Delai de production',
    quotationCondition: 'Condition du devis',
    quotationTerms: 'Conditions du devis',
    paymentDetails: 'Coordonnees de paiement',
    bankAddress: 'Adresse bancaire',
    notes: 'Notes',
  },
  ar: {
    quoteNo: 'رقم العرض',
    currency: 'العملة',
    tradeTerm: 'شرط التجارة',
    seller: 'البائع',
    buyer: 'المشتري',
    company: 'الشركة',
    customer: 'العميل',
    contact: 'جهة الاتصال',
    emailTel: 'البريد / الهاتف',
    address: 'العنوان',
    productDetails: 'تفاصيل المنتجات',
    item: 'رقم',
    productImage: 'صورة المنتج',
    unit: 'الوحدة',
    validUntil: 'الصلاحية',
    productionLeadTime: 'مدة الإنتاج',
    quotationCondition: 'شروط عرض السعر',
    quotationTerms: 'شروط عرض السعر',
    paymentDetails: 'تفاصيل الدفع',
    bankAddress: 'عنوان البنك',
    notes: 'ملاحظات',
  },
};

const translatedRemark = (remark: string, language: QuoteLanguage) => {
  if (!remark) return '';
  if (!remark.includes('Delivered to GUANG ZHOU')) return remark;

  const remarks: Record<QuoteLanguage, string> = {
    en: 'Delivered to GUANG ZHOU (EXW). Validity period: 15 days.',
    es: 'Entregado en Guangzhou (EXW). Validez de la oferta: 15 dias.',
    fr: 'Livraison a Guangzhou (EXW). Validite de l’offre : 15 jours.',
    ar: 'التسليم إلى قوانغتشو (EXW). صلاحية العرض: 15 يومًا.',
  };

  return remarks[language];
};

export function PiPreview({
  quote,
  customer,
  language,
  onLanguageChange,
  onPrint,
}: PiPreviewProps) {
  const copy = invoiceCopy[language];
  const contract = documentCopy[language];
  const paymentTerm = paymentTermTranslations[quote.paymentTerm]?.[language] ?? quote.paymentTerm;
  const locale = localeByLanguage[language];
  const currency = quote.profileSnapshot.currency || 'USD';
  const isArabic = language === 'ar';
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const moneyFormatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  });
  const formattedDate = dateFormatter.format(new Date());
  const formattedValidity = quote.validUntil
    ? dateFormatter.format(new Date(`${quote.validUntil}T00:00:00`))
    : '-';
  const emailAndPhone = [customer.email, customer.phone].filter(Boolean).join(' / ') || '-';
  const sellerEmailAndPhone = [quote.profileSnapshot.email, quote.profileSnapshot.phone]
    .filter(Boolean)
    .join(' / ') || '-';
  const documentNo = quote.type === 'Proforma Invoice' ? quote.piNo || quote.quoteNo : quote.quoteNo;
  const documentNoLabel = quote.type === 'Proforma Invoice' ? copy.piNo : contract.quoteNo;
  const bankRows = [
    [copy.beneficiary, quote.profileSnapshot.beneficiary],
    [copy.accountNo, quote.profileSnapshot.accountNo],
    [copy.bankName, quote.profileSnapshot.bankName],
    [copy.swiftCode, quote.profileSnapshot.swiftCode],
    [contract.bankAddress, quote.profileSnapshot.bankAddress],
  ].filter(([, value]) => value);

  return (
    <div className="pi-panel">
      <div className="pi-toolbar">
        <div>
          <span>A4 竖向预览</span>
          <strong>{documentNo}</strong>
        </div>
        <div className="pi-toolbar-actions">
          <label className="language-select" title="切换客户报价语言">
            <span>报价语言</span>
            <select
              aria-label="报价语言"
              value={language}
              onChange={(event) => onLanguageChange(event.target.value as QuoteLanguage)}
            >
              {quoteLanguages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <button className="icon-button" type="button" onClick={onPrint} title="打印报价单">
            <Printer size={16} />
          </button>
          <button className="icon-button" type="button" onClick={onPrint} title="通过系统打印另存为 PDF">
            <FileDown size={16} />
          </button>
        </div>
      </div>

      <div className="invoice-paper-stage">
        <article className={`invoice-document ${isArabic ? 'invoice-rtl' : ''}`} dir={isArabic ? 'rtl' : 'ltr'}>
          <header className="invoice-header">
            <StoredMediaImage
              className="invoice-logo"
              image={{
                dataUrl: quote.profileSnapshot.logoDataUrl,
                mediaId: quote.profileSnapshot.logoMediaId,
                fileName: quote.profileSnapshot.logoFileName || 'company-logo',
                mimeType: quote.profileSnapshot.logoMimeType || 'image/png',
                byteSize: quote.profileSnapshot.logoByteSize,
              }}
              fallbackSrc={companyLogo}
              alt={quote.profileSnapshot.companyName}
            />
            <div>
              <h2>{quote.profileSnapshot.companyName}</h2>
              {quote.profileSnapshot.website ? <p>{quote.profileSnapshot.website}</p> : null}
              <p>{quote.profileSnapshot.address || '-'}</p>
            </div>
          </header>

          <div className="invoice-title">{quoteDocumentTitles[quote.type][language]}</div>

          <div className="invoice-facts">
            <div><span>{documentNoLabel}</span><strong>{documentNo}</strong></div>
            <div><span>{copy.date}</span><strong>{formattedDate}</strong></div>
            <div><span>{contract.currency}</span><strong>{currency}</strong></div>
            <div><span>{contract.tradeTerm}</span><strong>{quote.tradeTerm}</strong></div>
          </div>

          <div className="invoice-party-grid">
            <section>
              <h3>{contract.seller}</h3>
              <dl>
                <div><dt>{contract.company}</dt><dd>{quote.profileSnapshot.companyName}</dd></div>
                <div><dt>{contract.contact}</dt><dd>{quote.profileSnapshot.contactName || quote.owner}</dd></div>
                <div><dt>{contract.emailTel}</dt><dd>{sellerEmailAndPhone}</dd></div>
              </dl>
            </section>
            <section>
              <h3>{contract.buyer}</h3>
              <dl>
                <div><dt>{contract.customer}</dt><dd>{customer.company || customer.contact}</dd></div>
                <div><dt>{contract.contact}</dt><dd>{customer.contact || '-'}</dd></div>
                <div><dt>{contract.emailTel}</dt><dd>{emailAndPhone}</dd></div>
                <div><dt>{contract.address}</dt><dd>{customer.address || '-'}</dd></div>
              </dl>
            </section>
          </div>

          <h3 className="invoice-section-title">{contract.productDetails}</h3>
          <table className="invoice-table">
            <colgroup>
              <col className="invoice-col-item" />
              <col className="invoice-col-image" />
              <col className="invoice-col-description" />
              <col className="invoice-col-qty" />
              <col className="invoice-col-unit" />
              <col className="invoice-col-specification" />
              <col className="invoice-col-price" />
              <col className="invoice-col-amount" />
            </colgroup>
            <thead>
              <tr>
                <th>{contract.item}</th>
                <th>{contract.productImage}</th>
                <th>{copy.description}</th>
                <th>{copy.qty}</th>
                <th>{contract.unit}</th>
                <th>{copy.specification}</th>
                <th>{copy.unitPrice}</th>
                <th>{copy.amount}</th>
              </tr>
            </thead>
            <tbody>
              {quote.lines.map((line, index) => (
                <tr key={line.id}>
                  <td className="invoice-center-cell">{index + 1}</td>
                  <td className="invoice-image-cell">
                    {line.image ? <StoredMediaImage image={line.image} alt={line.description} /> : null}
                  </td>
                  <td>{quoteLineDescription(line, language)}</td>
                  <td className="invoice-number-cell">{line.quantity}</td>
                  <td className="invoice-center-cell">{line.unit}</td>
                  <td>{line.specification}</td>
                  <td className="invoice-number-cell">{moneyFormatter.format(line.unitPrice)}</td>
                  <td className="invoice-number-cell">{moneyFormatter.format(lineAmount(line))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="invoice-totals">
            <div><span>{copy.subtotal}</span><strong>{moneyFormatter.format(subtotal(quote))}</strong></div>
            <div><span>{copy.shipping}</span><strong>{moneyFormatter.format(quote.freight)}</strong></div>
            <div><span>{copy.discount}</span><strong>{moneyFormatter.format(quote.discount)}</strong></div>
            <div className="invoice-grand"><span>{copy.total}</span><strong>{moneyFormatter.format(total(quote))}</strong></div>
          </div>

          <h3 className="invoice-section-title">{contract.quotationTerms}</h3>
          <div className="invoice-terms-grid">
            <div><span>{copy.paymentTerm}</span><strong>{paymentTerm}</strong></div>
            <div><span>{contract.validUntil}</span><strong>{formattedValidity}</strong></div>
            {quote.productionLeadTime ? <div className="invoice-term-wide"><span>{contract.productionLeadTime}</span><strong>{quote.productionLeadTime}</strong></div> : null}
            {quote.quotationCondition ? <div className="invoice-term-wide"><span>{contract.quotationCondition}</span><strong>{quote.quotationCondition}</strong></div> : null}
          </div>

          <h3 className="invoice-section-title">{contract.paymentDetails}</h3>
          <dl className="invoice-bank">
            {bankRows.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>

          {translatedRemark(quote.remark, language) || quote.profileSnapshot.paymentNote ? (
            <section className="invoice-notes">
              <h3>{contract.notes}</h3>
              {translatedRemark(quote.remark, language) ? <p>1. {translatedRemark(quote.remark, language)}</p> : null}
              {quote.profileSnapshot.paymentNote ? <p>2. {quote.profileSnapshot.paymentNote}</p> : null}
            </section>
          ) : null}

          <div className="signature-row">
            <div className="signature-party"><strong>{customer.company || customer.contact}</strong><span>{copy.buyer}</span></div>
            <div className="signature-party"><strong>{quote.profileSnapshot.companyName}</strong><span>{copy.seller}</span></div>
          </div>
        </article>
      </div>
    </div>
  );
}
