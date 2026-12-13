import ExcelJS from 'exceljs';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { embedInter } from './fonts';
import { safe } from './pdf-text.ts';
import { embedLogo } from './pdf-logo.ts';
import { makerAndName } from '#lib/product-label.js';
import { naturalCompare } from '#lib/sort.js';
import type { EquipmentValueRow, InsuredUnit } from '#lib/server/services/equipment-value.js';

// The equipment value page's two downloads — the value per product and the
// insurance list per unit — as CSV, XLSX and PDF. Each list is built once as a
// table and handed to three renderers, so the formats cannot disagree about a
// column or a sum. German, like every generated document.

export const EXPORT_LISTS = ['insurance', 'value'] as const;
export type ExportList = (typeof EXPORT_LISTS)[number];
export const EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

type Cell = string | number | Date | null;
type ColumnKind = 'text' | 'count' | 'money' | 'date';
type Column = { header: string; kind: ColumnKind; width: number };

export type ExportTable = {
	title: string;
	orgName: string;
	logoPath: string | null;
	generatedAt: Date;
	columns: Column[];
	rows: Cell[][];
	total: Cell[];
	notes: string[];
	filename: string;
};

const STATUS_DE: Record<string, string> = {
	AVAILABLE: '',
	UNAVAILABLE: 'Nicht verfügbar',
	MAINTENANCE: 'In Wartung',
	BROKEN: 'Defekt'
};

function categoryDe(category: { name: string; nameDe: string | null }) {
	return category.nameDe?.trim() || category.name;
}

const DAY: Intl.DateTimeFormatOptions = {
	day: '2-digit',
	month: '2-digit',
	year: 'numeric',
	timeZone: 'Europe/Berlin'
};

function money(n: number) {
	return n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
}

function dateStamp(d: Date) {
	return d.toISOString().slice(0, 10);
}

type Org = { name: string; logoPath: string | null };

export function insuranceTable(org: Org, units: InsuredUnit[], now = new Date()): ExportTable {
	const priced = units.filter((u) => u.price !== null);
	const sum = priced.reduce((s, u) => s + u.price!, 0);
	const unpriced = units.length - priced.length;
	return {
		title: 'Versicherungsliste',
		orgName: org.name,
		logoPath: org.logoPath,
		generatedAt: now,
		columns: [
			{ header: 'Nr.', kind: 'text', width: 5 },
			{ header: 'Inventar-Nr.', kind: 'text', width: 10 },
			{ header: 'Kategorie', kind: 'text', width: 10 },
			{ header: 'Hersteller', kind: 'text', width: 11 },
			{ header: 'Produkt', kind: 'text', width: 25 },
			{ header: 'Seriennummer', kind: 'text', width: 14 },
			{ header: 'Kaufdatum', kind: 'date', width: 8 },
			{ header: 'Zustand', kind: 'text', width: 7 },
			{ header: 'Neuwert netto', kind: 'money', width: 10 }
		],
		rows: units.map((u) => [
			`#${u.orgIndex}`,
			u.assetTag,
			categoryDe(u.category),
			u.manufacturerName,
			u.productName,
			u.serialNumber,
			u.purchaseDate,
			STATUS_DE[u.status] ?? u.status,
			u.price
		]),
		total: [null, null, null, null, `Summe (${units.length} Geräte)`, null, null, null, sum],
		notes: [
			'Neuwert: Netto-Einkaufspreis der Organisation je Produkt, ohne Umsatzsteuer.',
			...(unpriced > 0 ? [`${unpriced} Geräte ohne Preis sind in der Summe nicht enthalten.`] : [])
		],
		filename: `Versicherungsliste ${org.name} ${dateStamp(now)}`
	};
}

export function valueTable(org: Org, rows: EquipmentValueRow[], now = new Date()): ExportTable {
	const sorted = rows.toSorted(
		(a, b) =>
			a.category.sortOrder - b.category.sortOrder ||
			naturalCompare(categoryDe(a.category), categoryDe(b.category)) ||
			naturalCompare(
				makerAndName(a.manufacturerName, a.name),
				makerAndName(b.manufacturerName, b.name)
			)
	);
	const total = (pick: (r: EquipmentValueRow) => number | null) =>
		sorted.reduce((s, r) => s + (pick(r) ?? 0), 0);
	const unpriced = sorted.filter((r) => r.price === null);
	return {
		title: 'Equipment-Wert',
		orgName: org.name,
		logoPath: org.logoPath,
		generatedAt: now,
		columns: [
			{ header: 'Kategorie', kind: 'text', width: 14 },
			{ header: 'Hersteller', kind: 'text', width: 14 },
			{ header: 'Produkt', kind: 'text', width: 25 },
			{ header: 'Stück', kind: 'count', width: 6 },
			{ header: 'Versichert', kind: 'count', width: 7 },
			{ header: 'Netto-Preis', kind: 'money', width: 10 },
			{ header: 'Wert', kind: 'money', width: 11 },
			{ header: 'Versicherter Wert', kind: 'money', width: 12 }
		],
		rows: sorted.map((r) => [
			categoryDe(r.category),
			r.manufacturerName,
			r.name,
			r.units,
			r.insuredUnits,
			r.price,
			r.value,
			r.insuredValue
		]),
		total: [
			'Summe',
			null,
			null,
			total((r) => r.units),
			total((r) => r.insuredUnits),
			null,
			total((r) => r.value),
			total((r) => r.insuredValue)
		],
		notes: [
			'Netto-Einkaufspreis der Organisation je Produkt, ohne Umsatzsteuer.',
			...(unpriced.length > 0
				? [
						`${unpriced.length} Produkte (${unpriced.reduce((s, r) => s + r.units, 0)} Geräte) ohne Preis sind in den Summen nicht enthalten.`
					]
				: [])
		],
		filename: `Equipment-Wert ${org.name} ${dateStamp(now)}`
	};
}

// ── CSV ──────────────────────────────────────────────────────────────────────
// Semicolons and decimal commas, which is what a German Excel opens without an
// import dialog; the BOM makes it read the umlauts as UTF-8.

function csvCell(value: Cell, kind: ColumnKind): string {
	if (value === null || value === '') return '';
	let text: string;
	if (value instanceof Date) text = value.toLocaleDateString('de-DE', DAY);
	else if (typeof value === 'number')
		text = kind === 'money' ? value.toFixed(2).replace('.', ',') : String(value);
	else text = value;
	return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function tableCsv(table: ExportTable): string {
	const lines = [table.columns.map((c) => csvCell(c.header, 'text'))];
	for (const row of [...table.rows, table.total]) {
		lines.push(row.map((cell, i) => csvCell(cell, table.columns[i].kind)));
	}
	return '﻿' + lines.map((l) => l.join(';')).join('\r\n') + '\r\n';
}

// ── XLSX ─────────────────────────────────────────────────────────────────────

export async function tableXlsx(table: ExportTable): Promise<Uint8Array> {
	const book = new ExcelJS.Workbook();
	book.creator = 'Technikpool';
	book.created = table.generatedAt;
	const sheet = book.addWorksheet(table.title, {
		views: [{ state: 'frozen', ySplit: 1 }],
		pageSetup: {
			orientation: 'landscape',
			paperSize: 9,
			fitToPage: true,
			fitToWidth: 1,
			fitToHeight: 0
		}
	});
	sheet.columns = table.columns.map((c) => ({
		header: c.header,
		width: Math.round(c.width * 1.6),
		style:
			c.kind === 'money'
				? { numFmt: '#,##0.00 "€"' }
				: c.kind === 'date'
					? { numFmt: 'dd.mm.yyyy' }
					: {}
	}));
	sheet.getRow(1).font = { bold: true };
	for (const row of table.rows) sheet.addRow(row);
	const last = table.rows.length + 1;
	sheet.autoFilter = {
		from: { row: 1, column: 1 },
		to: { row: last, column: table.columns.length }
	};

	// The sums as formulas, so a row deleted in Excel moves them along.
	const totalRow = sheet.addRow(
		table.total.map((cell, i) => {
			if (typeof cell !== 'number') return cell;
			const col = sheet.getColumn(i + 1).letter;
			return { formula: `SUBTOTAL(9,${col}2:${col}${last})`, result: cell };
		})
	);
	totalRow.font = { bold: true };
	totalRow.border = { top: { style: 'thin' } };

	sheet.addRow([]);
	sheet.addRow([`${table.orgName} · Stand ${table.generatedAt.toLocaleDateString('de-DE', DAY)}`]);
	for (const note of table.notes) sheet.addRow([note]);

	return new Uint8Array(await book.xlsx.writeBuffer());
}

// ── PDF ──────────────────────────────────────────────────────────────────────

const PAGE_W = 841.89; // A4 landscape
const PAGE_H = 595.28;
const MARGIN = 40;
const CONTENT_W = PAGE_W - 2 * MARGIN;
const SIZE = 8;
const ROW_H = 13;
const muted = rgb(0.4, 0.4, 0.4);
const rule = rgb(0.82, 0.82, 0.82);

function pdfCell(value: Cell, kind: ColumnKind): string {
	if (value === null) return '';
	if (value instanceof Date) return value.toLocaleDateString('de-DE', DAY);
	if (typeof value === 'number') return kind === 'money' ? money(value) : String(value);
	return value;
}

/** Cuts text to the column with an ellipsis; a cell never wraps, rows stay one line. */
function fit(text: string, font: PDFFont, width: number) {
	const clean = safe(text, font);
	if (font.widthOfTextAtSize(clean, SIZE) <= width) return clean;
	let cut = clean;
	while (cut.length > 1 && font.widthOfTextAtSize(cut + '…', SIZE) > width) cut = cut.slice(0, -1);
	return cut + '…';
}

export async function tablePdf(table: ExportTable): Promise<Uint8Array> {
	const pdf = await PDFDocument.create();
	pdf.setTitle(`${table.title} – ${table.orgName}`);
	pdf.setCreator('Technikpool');
	const fonts = await embedInter(pdf);
	const logo = await embedLogo(pdf, table.logoPath);

	const unit = CONTENT_W / table.columns.reduce((s, c) => s + c.width, 0);
	const widths = table.columns.map((c) => c.width * unit);
	const xs = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((s, w) => s + w, 0));
	const PAD = 4;

	const drawRow = (page: PDFPage, y: number, cells: string[], font: PDFFont) => {
		cells.forEach((text, i) => {
			const width = widths[i] - PAD;
			const value = fit(text, font, width);
			const right = table.columns[i].kind === 'money' || table.columns[i].kind === 'count';
			const x = right ? xs[i] + widths[i] - PAD - font.widthOfTextAtSize(value, SIZE) : xs[i];
			page.drawText(value, { x, y, size: SIZE, font });
		});
	};

	const pages: PDFPage[] = [];
	let page!: PDFPage;
	let y = 0;
	const newPage = () => {
		page = pdf.addPage([PAGE_W, PAGE_H]);
		pages.push(page);
		y = PAGE_H - MARGIN;
		if (pages.length === 1) {
			if (logo) {
				const { width, height } = logo.scaleToFit(140, 40);
				page.drawImage(logo, { x: PAGE_W - MARGIN - width, y: y - height, width, height });
			}
			page.drawText(safe(table.title, fonts.bold), {
				x: MARGIN,
				y: y - 16,
				size: 16,
				font: fonts.bold
			});
			page.drawText(
				safe(
					`${table.orgName} · Stand ${table.generatedAt.toLocaleDateString('de-DE', DAY)}`,
					fonts.regular
				),
				{ x: MARGIN, y: y - 32, size: 9, font: fonts.regular, color: muted }
			);
			y -= 56;
		}
		drawRow(
			page,
			y,
			table.columns.map((c) => c.header),
			fonts.bold
		);
		page.drawLine({
			start: { x: MARGIN, y: y - 4 },
			end: { x: PAGE_W - MARGIN, y: y - 4 },
			thickness: 0.6,
			color: rule
		});
		y -= ROW_H + 2;
	};

	newPage();
	for (const row of table.rows) {
		if (y < MARGIN + 30) newPage();
		drawRow(
			page,
			y,
			row.map((cell, i) => pdfCell(cell, table.columns[i].kind)),
			fonts.regular
		);
		y -= ROW_H;
	}

	if (y < MARGIN + 30 + table.notes.length * 12) newPage();
	page.drawLine({
		start: { x: MARGIN, y: y + ROW_H - 4 },
		end: { x: PAGE_W - MARGIN, y: y + ROW_H - 4 },
		thickness: 0.8,
		color: rgb(0.2, 0.2, 0.2)
	});
	drawRow(
		page,
		y,
		table.total.map((cell, i) => pdfCell(cell, table.columns[i].kind)),
		fonts.bold
	);
	y -= ROW_H + 8;
	for (const note of table.notes) {
		page.drawText(safe(note, fonts.regular), {
			x: MARGIN,
			y,
			size: 8,
			font: fonts.regular,
			color: muted
		});
		y -= 12;
	}

	pages.forEach((p, i) => {
		const label = `Seite ${i + 1} von ${pages.length}`;
		p.drawText(label, {
			x: PAGE_W - MARGIN - fonts.regular.widthOfTextAtSize(label, 8),
			y: MARGIN - 20,
			size: 8,
			font: fonts.regular,
			color: muted
		});
	});

	return pdf.save();
}
