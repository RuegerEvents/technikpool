import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import {
	insuranceTable,
	tableCsv,
	tablePdf,
	tableXlsx,
	valueTable
} from './equipment-value-export.ts';
import { unitInsured } from '#lib/insurance.js';
import type { EquipmentValueRow, InsuredUnit } from '#lib/server/services/equipment-value.js';

const org = { name: 'Rüger Events', logoPath: null };
const now = new Date('2026-12-13T10:00:00Z');
const lights = { id: 'c1', name: 'Lighting', nameDe: 'Licht', color: '#fff', sortOrder: 1 };
const cables = { id: 'c2', name: 'Cables', nameDe: null, color: '#000', sortOrder: 2 };

const unit = (over: Partial<InsuredUnit>): InsuredUnit => ({
	assetId: 'a',
	orgIndex: 1,
	assetTag: null,
	serialNumber: null,
	purchaseDate: null,
	status: 'AVAILABLE',
	productId: 'p',
	productName: 'Spot',
	manufacturerName: 'Robe',
	category: lights,
	locationName: null,
	price: null,
	...over
});

describe('unitInsured', () => {
	it('follows the product unless the unit says otherwise', () => {
		expect(unitInsured(null, false)).toBe(true);
		expect(unitInsured(null, true)).toBe(false);
		expect(unitInsured(true, true)).toBe(true);
		expect(unitInsured(false, false)).toBe(false);
	});
});

describe('insurance list', () => {
	const units = [
		unit({
			orgIndex: 7,
			serialNumber: 'SN;1',
			price: 1234.5,
			purchaseDate: new Date('2024-03-01')
		}),
		unit({ orgIndex: 8, status: 'BROKEN', price: 1234.5 }),
		unit({ orgIndex: 9, productName: 'Kabel', category: cables })
	];
	const table = insuranceTable(org, units, now);

	it('sums only priced units and says how many have no price', () => {
		expect(table.total.at(-1)).toBe(2469);
		expect(table.notes.join(' ')).toContain('1 Geräte ohne Preis');
	});

	it('writes a CSV a German Excel opens', () => {
		const csv = tableCsv(table);
		expect(csv.startsWith('﻿Nr.;Inventar-Nr.;')).toBe(true);
		expect(csv).toContain('#7;;Licht;Robe;Spot;"SN;1";01.03.2024;;1234,50');
		expect(csv).toContain(';Defekt;');
		expect(csv).toContain('Summe (3 Geräte)');
	});

	it('renders XLSX with numbers and a sum formula', async () => {
		const book = new ExcelJS.Workbook();
		await book.xlsx.load((await tableXlsx(table)).buffer as ArrayBuffer);
		const sheet = book.worksheets[0];
		expect(sheet.getCell('I2').value).toBe(1234.5);
		expect(sheet.getCell('I5').value).toMatchObject({ formula: 'SUBTOTAL(9,I2:I4)' });
	});

	it('renders a PDF that runs over pages', async () => {
		const many = Array.from({ length: 120 }, (_, i) => unit({ orgIndex: i + 1, price: 10 }));
		const pdf = await PDFDocument.load(await tablePdf(insuranceTable(org, many, now)));
		expect(pdf.getPageCount()).toBeGreaterThan(1);
	});
});

describe('value list', () => {
	const row = (over: Partial<EquipmentValueRow>): EquipmentValueRow => ({
		id: 'p',
		name: 'Spot',
		imagePath: null,
		manufacturerName: 'Robe',
		category: lights,
		units: 4,
		damaged: 0,
		price: 100,
		value: 400,
		excluded: false,
		insuredUnits: 3,
		insuredValue: 300,
		...over
	});

	it('sums values and insured values', () => {
		const table = valueTable(
			org,
			[row({}), row({ id: 'q', price: null, value: null, insuredValue: null })],
			now
		);
		expect(table.total).toEqual(['Summe', null, null, 8, 6, null, 400, 300]);
		expect(table.notes.join(' ')).toContain('1 Produkte (4 Geräte) ohne Preis');
	});
});
