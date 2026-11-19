import 'package:flutter_test/flutter_test.dart';
import 'package:technikpool_scanner/cable_colors.dart';
import 'package:technikpool_scanner/cable_format.dart';
import 'package:technikpool_scanner/api/client.dart';
import 'package:technikpool_scanner/api/generated/export.dart';
import 'package:technikpool_scanner/demo/demo_api.dart';
import 'package:technikpool_scanner/demo/demo_data.dart';
import 'package:technikpool_scanner/inspection_due.dart';

/// The demo is what app-store reviewers see, and it is the one path with no
/// server behind it to catch a mistake — so it gets the tests.
void main() {
  late ApiClient api;

  setUp(() => api = demoApiClient(DemoBackend()));

  test('serves the fixture warehouse', () async {
    final me = await api.identity.getCurrentUser();
    expect(me.organizations, hasLength(2));
    // The rung travels with the organization, so a client can tell in advance
    // which actions the server will refuse — see MemberOrganization.
    expect(
      me.organizations.every((o) => o.role == MemberOrganizationRole.member),
      isTrue,
    );
    expect(await api.inventory.listLocations(), hasLength(3));
    expect(await api.inventory.listProductions(), hasLength(2));
    expect(await api.inventory.listCategories(), hasLength(3));
    expect(
      (await api.inventory.listAssets()).items,
      // The tagged fixture and the twelve untagged Schuko cables.
      hasLength(DemoData.assets().length + 12),
    );
  });

  test('filters assets by search and category', () async {
    final search = await api.inventory.listAssets(q: 'K2');
    expect(search.items, isNotEmpty);
    expect(search.items.every((a) => a.product.name.contains('K2')), isTrue);

    final lights = await api.inventory.listAssets(
      categoryId: 'catg_demo_light',
    );
    expect(
      lights.items.every((a) => a.product.category.id == 'catg_demo_light'),
      isTrue,
    );
  });

  test('a productionId naming nothing is refused, not silently emptied', () async {
    // Listing a production's kit is a read of that production, so the server
    // refuses rather than answering an empty page — a filter narrows a result,
    // it never quietly answers a different question.
    await expectLater(
      api.inventory.listAssets(productionId: 'prdn_does_not_exist'),
      throwsA(
        isA<Object>().having(
          (e) => (unwrapError(e) as ApiException).code,
          'code',
          'production_not_found',
        ),
      ),
    );

    final real = DemoData.productions.first;
    final page = await api.inventory.listAssets(productionId: real.id);
    expect(page.items, isNotNull);
  });

  test('a cable carries its structured half', () async {
    final detail = await api.inventory.getAssetByTag(tag: '40000013');
    expect(detail.product.cable, isNotNull);
    expect(detail.product.cable!.type, 'XLR');
    expect(detail.product.cable!.lengthCm, 1000);
    // Nothing else in the fixture is a cable, so a `cable` on a lamp would mean
    // the mapper is inventing one.
    final lamp = await api.inventory.getAssetByTag(tag: '40000001');
    expect(lamp.product.cable, isNull);
  });

  test('the cables carry their owner\'s colour code', () async {
    final colors = CableColors(await api.inventory.listCableColors());
    // Nordlicht marks its cables; Bühnenwerk does not, and is left out.
    expect(colors.organizationIds, [DemoData.nordlicht.id]);
    final xlr = await api.inventory.getAssetByTag(tag: '40000013');
    expect(
      colors.colorFor(xlr.organization.id, xlr.product.cable?.lengthCm)?.paletteKey,
      'yellow',
    );
    final loom = await api.inventory.getAssetByTag(tag: '40000015');
    final own = colors.colorFor(loom.organization.id, loom.product.cable?.lengthCm);
    expect(own?.paletteKey, isNull);
    expect(own?.customName, 'neongrün');
    // A lamp has no length, so no colour.
    final lamp = await api.inventory.getAssetByTag(tag: '40000001');
    expect(colors.colorFor(lamp.organization.id, lamp.product.cable?.lengthCm), isNull);
  });

  test('lists and scans carry the owner and length a colour needs', () async {
    final handout = await api.productionHandout.getProductionHandout(
      productionId: 'prdn_demo_festival',
      mode: HandoutMode.checkout,
    );
    final xlr = handout.items.firstWhere((i) => i.assetTag == '40000013');
    expect(xlr.ownerOrgId, DemoData.nordlicht.id);
    expect(xlr.lengthCm, 1000);
    final scan = await api.scanning.createScan(
      body: ScanRequest(
        assetTag: '40000015',
        targetType: ScanRequestTargetType.location,
        targetId: DemoData.locations.first.id,
      ),
    );
    expect(scan.asset.ownerOrgId, DemoData.nordlicht.id);
    expect(scan.asset.lengthCm, 2000);
    final kit = await api.bundles.getBundle(bundleId: DemoData.cableKit.id);
    expect(kit.units.map((u) => u.lengthCm), containsAll([1000, 2000]));
  });

  test('a loom carries its ways instead of a pair of ends', () async {
    final detail = await api.inventory.getAssetByTag(tag: '40000015');
    final cable = detail.product.cable;
    expect(cable, isNotNull);
    // No ends of its own: they are the ways, and something reading the pair
    // would otherwise show a loom as a cable with nothing on either end.
    expect(cable!.connectorA, isNull);
    expect(cable.ways, hasLength(2));
    expect(cable.ways.first.count, 6);
    expect(cableConnectors(cable), '6× Schuko M → Schuko F + XLR3 M → XLR3 F');
    // An ordinary lead has no ways, which is what tells the two apart.
    final xlr = await api.inventory.getAssetByTag(tag: '40000013');
    expect(xlr.product.cable!.ways, isEmpty);
  });

  test(
    'an unknown tag comes back as an ApiException, not a parse failure',
    () async {
      await expectLater(
        api.inventory.getAssetByTag(tag: '99999999'),
        throwsA(
          isA<Object>().having(
            (e) => (unwrapError(e) as ApiException).code,
            'code',
            'asset_not_found',
          ),
        ),
      );
    },
  );

  test('a scan onto a production is still there on the next lookup', () async {
    final production = (await api.inventory.listProductions()).first;
    final result = await api.scanning.createScan(
      body: ScanRequest(
        assetTag: '40000001',
        targetType: ScanRequestTargetType.production,
        targetId: production.id,
      ),
    );
    expect(result.action, ScanResultAction.checkedOut);
    expect(result.targetName, production.name);

    final detail = await api.inventory.getAssetByTag(tag: '40000001');
    expect(detail.currentProduction?.id, production.id);
    expect(detail.history.first.action, 'CHECKED_OUT');
  });

  test('a unit out on a production is listed on its shelf, saying so', () async {
    final production = (await api.inventory.listProductions()).first;
    await api.scanning.createScan(
      body: ScanRequest(
        assetTag: '40000001',
        targetType: ScanRequestTargetType.production,
        targetId: production.id,
      ),
    );
    final out = await api.inventory.listAssets(out: true);
    expect(out.items.map((a) => a.assetTag), ['40000001']);
    expect(out.items.single.checkedOutTo, production.name);
    final here = await api.inventory.listAssets(out: false);
    expect(here.items.map((a) => a.assetTag), isNot(contains('40000001')));
    final all = await api.inventory.listAssets();
    final unit = all.items.firstWhere((a) => a.assetTag == '40000001');
    expect(unit.location.id, out.items.single.location.id);

    final counts = await api.inventory.listInventoryProducts();
    final row = counts.firstWhere((c) => c.product.id == unit.product.id);
    expect(row.out, 1);
  });

  test('putting it on a shelf returns it from the production', () async {
    final production = (await api.inventory.listProductions()).first;
    final shelf = (await api.inventory.listLocations()).first;
    await api.scanning.createScan(
      body: ScanRequest(
        assetTag: '40000002',
        targetType: ScanRequestTargetType.production,
        targetId: production.id,
      ),
    );

    final result = await api.scanning.createScan(
      body: ScanRequest(
        assetTag: '40000002',
        targetType: ScanRequestTargetType.location,
        targetId: shelf.id,
      ),
    );
    expect(result.action, ScanResultAction.locationAssigned);
    expect(result.returnedFrom, [production.name]);

    final detail = await api.inventory.getAssetByTag(tag: '40000002');
    expect(detail.currentProduction, isNull);
    expect(detail.location.id, shelf.id);
  });

  // A serial number is a fallback for a sticker that has worn off, and it holds
  // only while it picks out one unit — see `resolveScannedCode` on the server.
  test('a serial number resolves when exactly one unit carries it', () async {
    final detail = await api.inventory.getAssetByTag(tag: 'MAC-0041');
    expect(detail.assetTag, '40000001');

    // Case and stray whitespace come off a worn label either way.
    expect(
      (await api.inventory.getAssetByTag(tag: '  mac-0041 ')).assetTag,
      '40000001',
    );
  });

  test('a serial number books the unit it identifies', () async {
    final shelf = (await api.inventory.listLocations()).first;
    final result = await api.scanning.createScan(
      body: ScanRequest(
        assetTag: 'MAC-0043',
        targetType: ScanRequestTargetType.location,
        targetId: shelf.id,
      ),
    );
    expect(result.asset.assetTag, '40000003');
  });

  test('a serial number on two units resolves to neither', () async {
    final assets = DemoData.assets();
    final twins = [
      assets[0],
      Asset(
        id: 'asset_demo_twin',
        assetTag: '40000099',
        serialNumber: assets[0].serialNumber,
        status: assets[0].status,
        product: assets[0].product,
        location: assets[0].location,
        organization: assets[0].organization,
      ),
    ];
    final ambiguous = demoApiClient(DemoBackend(assets: twins));

    await expectLater(
      ambiguous.inventory.getAssetByTag(tag: assets[0].serialNumber!),
      throwsA(
        isA<Object>().having(
          (e) => (unwrapError(e) as ApiException).code,
          'code',
          'serial_ambiguous',
        ),
      ),
    );

    // The printed tag still resolves — it is what disambiguates them.
    expect(
      (await ambiguous.inventory.getAssetByTag(tag: '40000099')).id,
      'asset_demo_twin',
    );
  });

  group('stocktake', () {
    const warehouse = 'loc_demo_warehouse';

    Matcher failsWith(String code) => throwsA(
      isA<Object>().having(
        (e) => (unwrapError(e) as ApiException).code,
        'code',
        code,
      ),
    );

    test('a seeded stocktake is open and counts scans', () async {
      final open = await api.stocktake.listStocktakes(status: StocktakeStatus.open);
      expect(open, hasLength(1));
      final id = open.single.id;
      expect(open.single.countingLocations.single.id, warehouse);

      final before = await api.stocktake.getStocktake(stocktakeId: id);
      expect(before.progress.found, 0);

      final found = await api.stocktake.scanIntoStocktake(
        stocktakeId: id,
        body: const StocktakeScanRequest(
          code: '40000001',
          locationId: warehouse,
        ),
      );
      expect(found.outcome, StocktakeScanResultOutcome.found);
      expect(found.item!.foundByMe, isTrue);

      // A second scan changes nothing and says who got there first.
      final again = await api.stocktake.scanIntoStocktake(
        stocktakeId: id,
        body: const StocktakeScanRequest(
          code: '40000001',
          locationId: warehouse,
        ),
      );
      expect(again.outcome, StocktakeScanResultOutcome.already);

      // 40000003 is in the truck, outside this stocktake's scope.
      final elsewhere = await api.stocktake.scanIntoStocktake(
        stocktakeId: id,
        body: const StocktakeScanRequest(
          code: '40000003',
          locationId: warehouse,
        ),
      );
      expect(elsewhere.outcome, StocktakeScanResultOutcome.unexpected);
      expect(elsewhere.item!.unexpectedReason, 'other_location');

      await expectLater(
        api.stocktake.scanIntoStocktake(
          stocktakeId: id,
          body: const StocktakeScanRequest(code: 'nope', locationId: warehouse),
        ),
        failsWith('asset_not_found'),
      );

      final after = await api.stocktake.getStocktake(stocktakeId: id);
      expect(after.progress.found, 1);
      expect(after.progress.unexpected, 1);
    });

    test('ticks by hand, unticks and counts loose products', () async {
      final id = (await api.stocktake.listStocktakes()).single.id;

      final ticked = await api.stocktake.tickStocktakeItems(
        stocktakeId: id,
        body: const StocktakeTickRequest(
          assetIds: ['asset_demo_40000002', 'asset_demo_40000004'],
          locationId: warehouse,
          via: StocktakeTickRequestVia.manual,
        ),
      );
      expect(ticked.ticked, 2);

      await api.stocktake.untickStocktakeItem(
        stocktakeId: id,
        assetId: 'asset_demo_40000004',
      );
      await expectLater(
        api.stocktake.untickStocktakeItem(
          stocktakeId: id,
          assetId: 'asset_demo_40000004',
        ),
        failsWith('stocktake_not_found_yet'),
      );

      final detail = await api.stocktake.getStocktake(stocktakeId: id);
      final cable = detail.products.single;
      await api.stocktake.setStocktakeCount(
        stocktakeId: id,
        body: StocktakeCountRequest(
          productId: cable.productId,
          locationId: warehouse,
          count: 18,
        ),
      );

      final counted = await api.stocktake.getStocktake(stocktakeId: id);
      expect(counted.products.single.counted, 18);
      expect(
        counted.products.single.locations
            .firstWhere((l) => l.location.id == warehouse)
            .myCount,
        18,
      );
      // One unit ticked, eighteen cables counted.
      expect(counted.progress.found, 19);
    });

    test('a count made from a stale number is refused', () async {
      final id = (await api.stocktake.listStocktakes()).single.id;
      final cable = (await api.stocktake.getStocktake(stocktakeId: id))
          .products
          .single;
      await api.stocktake.setStocktakeCount(
        stocktakeId: id,
        body: StocktakeCountRequest(
          productId: cable.productId,
          locationId: warehouse,
          count: 18,
        ),
      );
      // 18 is stored; this device still thinks 17.
      await expectLater(
        api.stocktake.setStocktakeCount(
          stocktakeId: id,
          body: StocktakeCountRequest(
            productId: cable.productId,
            locationId: warehouse,
            count: 18,
            previous: 17,
          ),
        ),
        failsWith('stocktake_count_changed'),
      );
      await api.stocktake.setStocktakeCount(
        stocktakeId: id,
        body: StocktakeCountRequest(
          productId: cable.productId,
          locationId: warehouse,
          count: 19,
          previous: 18,
        ),
      );
      final counted = await api.stocktake.getStocktake(stocktakeId: id);
      expect(counted.products.single.counted, 19);
    });

    test('closing freezes it', () async {
      final id = (await api.stocktake.listStocktakes()).single.id;
      final closed = await api.stocktake.closeStocktake(stocktakeId: id);
      expect(closed.status, StocktakeStatus.closed);
      expect(await api.stocktake.listStocktakes(status: StocktakeStatus.open), isEmpty);

      final detail = await api.stocktake.getStocktake(stocktakeId: id);
      expect(
        detail.items.every((i) => i.state == StocktakeItemState.missing),
        isTrue,
      );
      await expectLater(
        api.stocktake.scanIntoStocktake(
          stocktakeId: id,
          body: const StocktakeScanRequest(
            code: '40000001',
            locationId: warehouse,
          ),
        ),
        failsWith('stocktake_closed'),
      );
    });

    test('previews and starts a new one', () async {
      final preview = await api.stocktake.previewStocktake(
        body: const StocktakeScopeRequest(
          organizationId: 'org_demo_nordlicht',
          categoryIds: ['catg_demo_light'],
        ),
      );
      expect(preview.units, greaterThan(0));
      // The seeded stocktake already counts the warehouse's lights.
      expect(preview.overlaps, isNotEmpty);

      final created = await api.stocktake.createStocktake(
        body: const StocktakeCreateRequest(
          organizationId: 'org_demo_nordlicht',
          name: 'Licht',
          categoryIds: ['catg_demo_light'],
        ),
      );
      expect(created.status, StocktakeStatus.open);
      expect(created.progress.expected, preview.units);
      expect(
        await api.stocktake.listStocktakes(status: StocktakeStatus.open),
        hasLength(2),
      );
    });
  });

  group('case check', () {
    Matcher failsWith(String code) => throwsA(
      isA<Object>().having(
        (e) => (unwrapError(e) as ApiException).code,
        'code',
        code,
      ),
    );

    test('the kit tag opens the kit with nothing ticked', () async {
      final check = await api.caseCheck.getCaseCheckByCode(
        code: DemoData.cableKit.tag,
      );
      expect(check.kind, CaseKind.bundle);
      expect(check.tag, DemoData.cableKit.tag);
      expect(check.items, hasLength(3));
      expect(check.scannedAssetId, isNull);
      expect(check.lastCheck, isNull);
    });

    test('a unit in the kit opens the kit and counts as found', () async {
      final check = await api.caseCheck.getCaseCheckByCode(code: '40000014');
      expect(check.id, DemoData.cableKit.id);
      expect(check.scannedAssetId, 'asset_demo_40000014');
    });

    test('a unit in no case is refused', () {
      expect(
        api.caseCheck.getCaseCheckByCode(code: '40000001'),
        failsWith('not_a_case'),
      );
    });

    test('recording writes the history and the last check', () async {
      final result = await api.caseCheck.recordCaseCheck(
        body: CaseCheckRequest(
          kind: CaseKind.bundle,
          id: DemoData.cableKit.id,
          foundAssetIds: ['asset_demo_40000013', 'asset_demo_40000015'],
        ),
      );
      expect(result.found, 2);
      expect(result.missing, 1);

      final detail = await api.inventory.getAssetByTag(tag: '40000014');
      expect(detail.history.first.action, 'CASE_CHECKED');
      final again = await api.caseCheck.getCaseCheckByCode(
        code: DemoData.cableKit.tag,
      );
      expect(again.lastCheck?.found, 2);
      expect(again.lastCheck?.expected, 3);
    });

    test('a case label carries its tag in either size', () async {
      final large = await api.caseCheck.getCaseLabel(
        kind: CaseKind.bundle,
        id: DemoData.cableKit.id,
      );
      expect(large.size, CaseLabelSize.large);
      expect(large.zpl, startsWith('^XA'));
      expect(large.zpl, endsWith('^XZ'));
      expect(large.zpl, contains('^BXN,14,200^FD${DemoData.cableKit.tag}^FS'));
      expect(Uri.parse(large.previewUrl).queryParameters['zpl'], large.zpl);

      final small = await api.caseCheck.getCaseLabel(
        kind: CaseKind.bundle,
        id: DemoData.cableKit.id,
        size: CaseLabelSize.small,
      );
      expect(small.size, CaseLabelSize.small);
      expect(small.widthMm, 76);
      expect(small.zpl, contains('^PW608'));
    });
  });

  test('a production check ticks what is out on it and closes', () async {
    await api.scanning.createScan(
      body: const ScanRequest(
        assetTag: '40000001',
        targetType: ScanRequestTargetType.production,
        targetId: 'prdn_demo_festival',
      ),
    );
    final check = await api.productionCheck.startProductionCheck(
      productionId: 'prdn_demo_festival',
    );
    expect(check.items.map((i) => i.assetTag), contains('40000001'));

    // Starting again joins the open one rather than opening a second.
    final joined = await api.productionCheck.startProductionCheck(
      productionId: 'prdn_demo_festival',
    );
    expect(joined.id, check.id);

    final scan = await api.productionCheck.scanIntoProductionCheck(
      checkId: check.id,
      body: const ProductionCheckScanRequest(code: '40000001'),
    );
    expect(scan.result, ProductionCheckScanResultResult.ticked);
    final again = await api.productionCheck.scanIntoProductionCheck(
      checkId: check.id,
      body: const ProductionCheckScanRequest(code: '40000001'),
    );
    expect(again.result, ProductionCheckScanResultResult.already);

    final result = await api.productionCheck.closeProductionCheck(checkId: check.id);
    expect(result.found, greaterThanOrEqualTo(1));
    await expectLater(
      api.productionCheck.scanIntoProductionCheck(
        checkId: check.id,
        body: const ProductionCheckScanRequest(code: '40000001'),
      ),
      throwsA(
        isA<Object>().having(
          (e) => (unwrapError(e) as ApiException).code,
          'code',
          'check_closed',
        ),
      ),
    );
  });

  test('a check lists the untagged cables as one counted line', () async {
    final check = await api.productionCheck.startProductionCheck(
      productionId: 'prdn_demo_festival',
    );
    final line = check.lines!.single;
    expect(line.productName, 'Schuko 5 m');
    expect(line.total, 10);
    expect(line.done, 0);

    final counted = await api.productionCheck.setProductionCheckLine(
      checkId: check.id,
      body: ProductionListLineCount(key: line.key, count: 7),
    );
    expect(counted.done, 7);
    final after = await api.productionCheck.getProductionCheck(checkId: check.id);
    expect(after.lines!.single.done, 7);
    expect(after.items.where((i) => i.tick != null), hasLength(7));
  });

  group('handout', () {
    const festival = 'prdn_demo_festival';

    test('hands out by scan, by tick and by count, and undoes a tick', () async {
      var list = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
      );
      expect(list.items.where((i) => i.done), isEmpty);
      final line = list.lines.single;
      expect(line.total, 10);

      final scan = await api.productionHandout.scanIntoProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
        body: const HandoutScanRequest(code: '40000001'),
      );
      expect(scan.action, ScanResultAction.checkedOut);

      // Ticked by hand: the label was checked by eye.
      await api.productionHandout.tickProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
        body: const ProductionHandoutTickRequest(
          assetIds: ['asset_demo_40000002'],
          done: true,
        ),
      );
      final counted = await api.productionHandout.setProductionHandoutLine(
        productionId: festival,
        mode: HandoutMode.checkout,
        body: ProductionListLineCount(key: line.key, count: 4),
      );
      expect(counted.done, 4);

      list = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
      );
      expect(list.items.where((i) => i.done), hasLength(6));
      expect(list.lines.single.done, 4);

      // Unticked again: back to booked, still on the list.
      await api.productionHandout.tickProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
        body: const ProductionHandoutTickRequest(
          assetIds: ['asset_demo_40000002'],
          done: false,
        ),
      );
      list = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
      );
      final unit = list.items.singleWhere((i) => i.assetId == 'asset_demo_40000002');
      expect(unit.done, isFalse);
      expect(unit.status, ProductionHandoutItemStatus.approved);
    });

    test('takes back what went out, onto its own shelf', () async {
      await api.productionHandout.tickProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
        body: const ProductionHandoutTickRequest(
          assetIds: ['asset_demo_40000001', 'asset_demo_40000006'],
          done: true,
        ),
      );
      var back = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkin,
      );
      // What is out, and what is booked but was never handed out.
      expect(
        back.items.where((i) => i.status == ProductionHandoutItemStatus.checkedOut),
        hasLength(2),
      );
      expect(back.items.where((i) => i.done), isEmpty);

      final scan = await api.productionHandout.scanIntoProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkin,
        body: const HandoutScanRequest(code: '40000006'),
      );
      expect(scan.action, ScanResultAction.locationAssigned);
      expect(scan.returnedFrom, ['Hafenfest Open Air']);

      back = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkin,
      );
      expect(
        back.items.singleWhere((i) => i.assetId == 'asset_demo_40000006').done,
        isTrue,
      );
    });

    test('takes back what was booked but never handed out', () async {
      final back = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkin,
      );
      final unit = back.items.singleWhere((i) => i.assetId == 'asset_demo_40000004');
      expect(unit.status, ProductionHandoutItemStatus.approved);
      expect(unit.done, isFalse);

      final scan = await api.productionHandout.scanIntoProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkin,
        body: const HandoutScanRequest(code: '40000004'),
      );
      expect(scan.returnedFrom, ['Hafenfest Open Air']);

      final counted = await api.productionHandout.setProductionHandoutLine(
        productionId: festival,
        mode: HandoutMode.checkin,
        body: ProductionListLineCount(key: back.lines.single.key, count: 3),
      );
      expect(counted.done, 3);

      final out = await api.productionHandout.getProductionHandout(
        productionId: festival,
        mode: HandoutMode.checkout,
      );
      // Back is back: what returned is no longer on the hand-out list.
      expect(out.items.map((i) => i.assetId), isNot(contains('asset_demo_40000004')));
      expect(out.lines.single.total, 7);
    });
  });

  group('inspection', () {
    Matcher failsWith(String code) => throwsA(
      isA<Object>().having(
        (e) => (unwrapError(e) as ApiException).code,
        'code',
        code,
      ),
    );

    final today = inspectionRequestDate(DateTime.now());

    test('the lookup carries the interval, the due date and the history', () async {
      final detail = await api.inventory.getAssetByTag(tag: '40000001');
      expect(detail.inspectionIntervalMonths, 12);
      expect(detail.inspections, hasLength(1));
      expect(detail.nextInspectionDue, isNotNull);

      // A product without an interval is not tracked at all.
      final speaker = await api.inventory.getAssetByTag(tag: '40000006');
      expect(speaker.inspectionIntervalMonths, isNull);
      expect(speaker.nextInspectionDue, isNull);

      // Never inspected: due since the unit was registered.
      final par = await api.inventory.getAssetByTag(tag: '40000004');
      expect(par.inspections, isEmpty);
      expect(par.nextInspectionDue!.isBefore(DateTime.now()), isTrue);
    });

    test('a pass moves the due date on by the interval', () async {
      final recorded = await api.inspection.recordInspection(
        body: InspectionRequest(
          code: '40000004',
          performedAt: today,
          result: InspectionResult.passed,
          inspectorName: '  Prüfdienst Nord  ',
        ),
      );
      expect(recorded.markedBroken, isFalse);
      expect(recorded.inspection.inspectorName, 'Prüfdienst Nord');
      expect(recorded.inspectionIntervalMonths, 12);
      final now = DateTime.now();
      expect(recorded.nextInspectionDue, DateTime.utc(now.year + 1, now.month, now.day));

      final detail = await api.inventory.getAssetByTag(tag: '40000004');
      expect(detail.inspections!.first.id, recorded.inspection.id);
      expect(detail.history.first.action, 'INSPECTED');
    });

    test('a fail marks the unit broken and leaves it due that day', () async {
      final recorded = await api.inspection.recordInspection(
        body: InspectionRequest(
          code: 'MAC-0042',
          performedAt: today,
          result: InspectionResult.failed,
        ),
      );
      expect(recorded.markedBroken, isTrue);
      expect(recorded.asset.status, AssetStatus.broken);
      expect(recorded.nextInspectionDue, recorded.inspection.performedAt);

      // Deleting it derives the date again from what is left, and the unit
      // stays broken: that is for someone to decide.
      final deleted = await api.inspection.deleteInspection(
        inspectionId: recorded.inspection.id,
      );
      expect(deleted.assetId, recorded.asset.id);
      expect(deleted.nextInspectionDue!.isAfter(recorded.inspection.performedAt), isTrue);

      final detail = await api.inventory.getAssetByTag(tag: '40000002');
      expect(detail.status, AssetStatus.broken);
      expect(
        detail.inspections!.map((i) => i.id),
        isNot(contains(recorded.inspection.id)),
      );
      expect(detail.history.first.action, 'INSPECTION_DELETED');
    });

    test('a failed unit that was broken already is not marked again', () async {
      final recorded = await api.inspection.recordInspection(
        body: InspectionRequest(
          code: '40000009',
          performedAt: today,
          result: InspectionResult.failed,
        ),
      );
      expect(recorded.markedBroken, isFalse);
    });

    test('refuses what a server refuses', () async {
      final ahead = inspectionRequestDate(
        DateTime.now().add(const Duration(days: 3)),
      );
      expect(
        api.inspection.recordInspection(
          body: InspectionRequest(
            code: '40000001',
            performedAt: ahead,
            result: InspectionResult.passed,
          ),
        ),
        failsWith('invalid_request'),
      );
      expect(
        api.inspection.recordInspection(
          body: const InspectionRequest(
            code: '40000001',
            performedAt: '2026-02-30',
            result: InspectionResult.passed,
          ),
        ),
        failsWith('invalid_request'),
      );
      expect(
        api.inspection.recordInspection(
          body: InspectionRequest(
            code: '99999999',
            performedAt: today,
            result: InspectionResult.passed,
          ),
        ),
        failsWith('asset_not_found'),
      );
      // Lent in from the other organization: not ours to inspect.
      expect(
        api.inspection.recordInspection(
          body: InspectionRequest(
            code: '40000011',
            performedAt: today,
            result: InspectionResult.passed,
          ),
        ),
        failsWith('forbidden'),
      );
      expect(
        api.inspection.deleteInspection(inspectionId: 'insp_nope'),
        failsWith('not_found'),
      );
    });
  });

  group('bundles', () {
    final kitId = DemoData.cableKit.id;

    Matcher failsWith(String code) => throwsA(
      isA<Object>().having(
        (e) => (unwrapError(e) as ApiException).code,
        'code',
        code,
      ),
    );

    test('lists the kit, finds it by what is in it, and opens it', () async {
      final all = await api.bundles.listBundles();
      expect(all.map((b) => b.id), contains(kitId));
      // A search matches what the kit holds, not only its own name.
      final byContent = await api.bundles.listBundles(q: 'xlr');
      expect(byContent.single.id, kitId);
      expect(await api.bundles.listBundles(q: 'nothing like it'), isEmpty);

      final kit = await api.bundles.getBundle(bundleId: kitId);
      expect(kit.unitCount, 3);
      expect(kit.canEdit, isTrue);
      expect(kit.location?.name, 'Lager Hamburg');
    });

    test('a scan puts a unit in, says what else it is, and moves on asking', () async {
      final added = await api.bundles.scanIntoBundle(
        bundleId: kitId,
        body: const BundleScanRequest(code: '40000004'),
      );
      expect(added.outcome, BundleScanOutcome.added);
      expect(added.bundle.unitCount, 4);

      final again = await api.bundles.scanIntoBundle(
        bundleId: kitId,
        body: const BundleScanRequest(code: '40000004'),
      );
      expect(again.outcome, BundleScanOutcome.alreadyIn);

      final unknown = await api.bundles.scanIntoBundle(
        bundleId: kitId,
        body: const BundleScanRequest(code: '49999999'),
      );
      expect(unknown.outcome, BundleScanOutcome.notFound);

      // A kit does not go inside itself.
      await expectLater(
        api.bundles.scanIntoBundle(
          bundleId: kitId,
          body: BundleScanRequest(code: DemoData.cableKit.tag),
        ),
        failsWith('conflict'),
      );

      // A second kit: the unit is in the first, so it is moved only on request.
      final other = await api.bundles.createBundle(
        body: const BundleCreateRequest(
          organizationId: 'org_demo_nordlicht',
          name: 'Lichtkiste',
          categoryId: 'catg_demo_light',
          tag: 'K-0002',
        ),
      );
      expect(other.units, isEmpty);
      final asked = await api.bundles.scanIntoBundle(
        bundleId: other.id,
        body: const BundleScanRequest(code: '40000004'),
      );
      expect(asked.outcome, BundleScanOutcome.inOtherBundle);
      expect(asked.otherBundle?.name, DemoData.cableKit.name);
      final moved = await api.bundles.scanIntoBundle(
        bundleId: other.id,
        body: const BundleScanRequest(code: '40000004', moveFromOtherBundle: true),
      );
      expect(moved.outcome, BundleScanOutcome.added);
      expect((await api.bundles.getBundle(bundleId: kitId)).unitCount, 3);

      // The new kit opens a case check by its tag like the seeded one.
      final check = await api.caseCheck.getCaseCheckByCode(code: 'K-0002');
      expect(check.id, other.id);
      expect(check.items, hasLength(1));

      final out = await api.bundles.removeFromBundle(
        bundleId: other.id,
        assetId: 'asset_demo_40000004',
      );
      expect(out.units, isEmpty);
    });

    test('a kit\'s sticker puts that kit inside, one level deep', () async {
      final set = await api.bundles.createBundle(
        body: const BundleCreateRequest(
          organizationId: 'org_demo_nordlicht',
          name: 'PowerCon-Set',
          categoryId: 'catg_demo_light',
          tag: 'K-0003',
        ),
      );
      final added = await api.bundles.scanIntoBundle(
        bundleId: kitId,
        body: const BundleScanRequest(code: 'K-0003'),
      );
      expect(added.outcome, BundleScanOutcome.added);
      expect(added.scannedBundle?.id, set.id);
      expect(added.bundle.innerBundles.single.name, 'PowerCon-Set');
      final inner = await api.bundles.getBundle(bundleId: set.id);
      expect(inner.parentBundle?.id, kitId);

      final again = await api.bundles.scanIntoBundle(
        bundleId: kitId,
        body: const BundleScanRequest(code: 'K-0003'),
      );
      expect(again.outcome, BundleScanOutcome.alreadyIn);

      // Two levels deep is refused both ways round.
      await expectLater(
        api.bundles.scanIntoBundle(
          bundleId: set.id,
          body: BundleScanRequest(code: DemoData.cableKit.tag),
        ),
        failsWith('conflict'),
      );

      final out = await api.bundles.removeBundleFromBundle(
        bundleId: kitId,
        innerBundleId: set.id,
      );
      expect(out.innerBundles, isEmpty);
      expect((await api.bundles.getBundle(bundleId: set.id)).parentBundle, isNull);
    });

    test('loose cables go in by name, untagged first', () async {
      expect(await api.bundles.searchLooseForBundle(bundleId: kitId, q: 's'), isEmpty);
      final groups = await api.bundles.searchLooseForBundle(bundleId: kitId, q: 'schuko');
      final schuko = groups.single;
      expect(schuko.available, 12);
      expect(schuko.untagged, 12);

      final result = await api.bundles.addLooseToBundle(
        bundleId: kitId,
        body: LooseAddRequest(
          productId: schuko.productId,
          locationId: schuko.locationId,
          count: 5,
        ),
      );
      expect(result.count, 5);
      expect(result.bundle.unitCount, 8);
      final left = await api.bundles.searchLooseForBundle(bundleId: kitId, q: 'schuko');
      expect(left.single.available, 7);
    });

    test('a kit of the other organization is read-only', () async {
      final refused = api.bundles.createBundle(
        body: const BundleCreateRequest(
          organizationId: 'org_demo_buehnenwerk',
          name: 'Fremde Kiste',
          categoryId: 'catg_demo_sound',
        ),
      );
      await expectLater(
        refused,
        throwsA(
          isA<Object>().having(
            (e) => (unwrapError(e) as ApiException).code,
            'code',
            'forbidden',
          ),
        ),
      );
    });
  });

  test('hands out what was never booked, found by name', () async {
    const festival = 'prdn_demo_festival';
    expect(
      await api.productionHandout.searchProductionHandoutAdditions(
        productionId: festival,
        q: 'x',
      ),
      isEmpty,
    );
    // Ten of the twelve untagged Schuko cables are booked; two are free.
    final hits = await api.productionHandout.searchProductionHandoutAdditions(
      productionId: festival,
      q: 'schuko',
    );
    final schuko = hits.single;
    expect(schuko.available, 2);

    final result = await api.productionHandout.handOutProductionAdditions(
      productionId: festival,
      body: HandoutAdditionRequest(
        productId: schuko.productId,
        ownerId: schuko.organizationId,
        locationId: schuko.locationId,
        count: 5,
      ),
    );
    // Asked for more than there was: only what was free went out.
    expect(result.count, 2);
    final list = await api.productionHandout.getProductionHandout(
      productionId: festival,
      mode: HandoutMode.checkout,
    );
    expect(list.lines.single.total, 12);
    expect(
      await api.productionHandout.searchProductionHandoutAdditions(
        productionId: festival,
        q: 'schuko',
      ),
      isEmpty,
    );
  });

  group('new devices', () {
    const nordlicht = 'org_demo_nordlicht';
    const warehouse = 'loc_demo_warehouse';
    Matcher failsWith(String code) => throwsA(
      isA<Object>().having(
        (e) => (unwrapError(e) as ApiException).code,
        'code',
        code,
      ),
    );

    test('a new product, then units of it by tag and without one', () async {
      final product = await api.catalog.createProduct(
        body: const ProductCreateRequest(
          organizationId: nordlicht,
          name: 'Powercon 3 m',
          categoryId: 'catg_demo_light',
        ),
      );
      // The same name again is refused, as the server's unique index does.
      await expectLater(
        api.catalog.createProduct(
          body: const ProductCreateRequest(
            organizationId: nordlicht,
            name: 'powercon 3 m',
            categoryId: 'catg_demo_light',
          ),
        ),
        failsWith('conflict'),
      );
      final found = await api.catalog.listProducts(q: 'powercon');
      expect(found.items.single.id, product.id);

      final unit = await api.inventory.createAsset(
        body: AssetCreateRequest(
          productId: product.id,
          organizationId: nordlicht,
          locationId: warehouse,
          assetTag: '40000100',
          bundleId: DemoData.cableKit.id,
        ),
      );
      expect(unit.bundleId, DemoData.cableKit.id);
      expect((await api.inventory.getAssetByTag(tag: '40000100')).product.id, product.id);
      await expectLater(
        api.inventory.createAsset(
          body: AssetCreateRequest(
            productId: product.id,
            organizationId: nordlicht,
            locationId: warehouse,
            assetTag: '40000100',
          ),
        ),
        failsWith('asset_tag_in_use'),
      );

      final untagged = await api.inventory.createUntaggedAssets(
        body: UntaggedAssetsRequest(
          organizationId: nordlicht,
          locationId: warehouse,
          productId: product.id,
          count: 4,
          bundleId: DemoData.cableKit.id,
        ),
      );
      expect(untagged.assets, hasLength(4));
      expect(untagged.assets.every((a) => a.assetTag == null), isTrue);
      final kit = await api.bundles.getBundle(bundleId: DemoData.cableKit.id);
      expect(kit.unitCount, 3 + 1 + 4);
    });

    test('the other organization is refused', () async {
      await expectLater(
        api.inventory.createUntaggedAssets(
          body: const UntaggedAssetsRequest(
            organizationId: 'org_demo_buehnenwerk',
            locationId: 'loc_demo_venue',
            productId: 'prd_demo_xlr',
            count: 2,
          ),
        ),
        failsWith('forbidden'),
      );
      expect(await api.catalog.listManufacturers(), isNotEmpty);
    });
  });

  test('a product can be marked not interchangeable and back', () async {
    final before = await api.catalog.getProduct(productId: 'prd_demo_xlr');
    expect(before.notInterchangeable, isFalse);
    final marked = await api.catalog.updateProduct(
      productId: 'prd_demo_xlr',
      body: const ProductUpdateRequest(notInterchangeable: true),
    );
    expect(marked.product.notInterchangeable, isTrue);
    expect((await api.catalog.getProduct(productId: 'prd_demo_xlr')).notInterchangeable, isTrue);
    final cleared = await api.catalog.updateProduct(
      productId: 'prd_demo_xlr',
      body: const ProductUpdateRequest(notInterchangeable: false),
    );
    expect(cleared.product.notInterchangeable, isFalse);
  });

  test('counts the inventory by product, with or without kit members', () async {
    final all = await api.inventory.listInventoryProducts();
    final xlr = all.singleWhere((r) => r.product.id == 'prd_demo_xlr');
    expect(xlr.count, 2);
    final schuko = all.singleWhere((r) => r.product.name == 'Schuko 5 m');
    expect(schuko.untagged, 12);

    final loose = await api.inventory.listInventoryProducts(looseOnly: true);
    expect(loose.where((r) => r.product.id == 'prd_demo_xlr'), isEmpty);

    final narrowed = await api.inventory.listInventoryProducts(
      q: 'k2',
      locationId: 'loc_demo_warehouse',
    );
    expect(narrowed.single.product.name, 'K2');
  });

  test('a unit opens by id, with or without a tag', () async {
    final tagged = await api.inventory.getAsset(assetId: 'asset_demo_40000001');
    expect(tagged.assetTag, '40000001');
    final untagged = await api.inventory.getAsset(assetId: 'asset_demo_schuko_1');
    expect(untagged.assetTag, isNull);
    expect(untagged.product.name, 'Schuko 5 m');
  });

  group('swapping linked units', () {
    // A loose XLR beside the kit's two, so one can take a kit member's place.
    ApiClient withSpareXlr({AssetStatus status = AssetStatus.available}) {
      final assets = DemoData.assets();
      final kitXlr = assets.firstWhere((a) => a.assetTag == '40000013');
      return demoApiClient(
        DemoBackend(
          assets: [
            ...assets,
            Asset(
              id: 'asset_demo_spare',
              assetTag: '40000099',
              orgIndex: 99,
              status: status,
              product: kitXlr.product,
              location: DemoData.locations[1],
              organization: kitXlr.organization,
            ),
          ],
        ),
      );
    }

    test('handing out a loose unit takes the place of a booked kit member', () async {
      final api = withSpareXlr();
      final scan = await api.productionHandout.scanIntoProductionHandout(
        productionId: 'prdn_demo_festival',
        mode: HandoutMode.checkout,
        body: const HandoutScanRequest(code: '40000099'),
      );
      expect(scan.swap?.partnerLabel, '40000013');
      expect(scan.swap?.joined, contains(DemoData.cableKit.tag));
      // The spare was loose, so the one it replaced is loose now.
      expect(scan.swap?.partnerTo, isNull);

      final spare = await api.inventory.getAssetByTag(tag: '40000099');
      expect(spare.bundleId, DemoData.cableKit.id);
      expect(spare.history.map((t) => t.action), contains('SWAPPED'));
      final replaced = await api.inventory.getAssetByTag(tag: '40000013');
      expect(replaced.bundleId, isNull);
      expect(replaced.history.first.swap?.partnerLabel, '40000099');

      // The booking went with the place: the replaced unit is off the list.
      final list = await api.productionHandout.getProductionHandout(
        productionId: 'prdn_demo_festival',
        mode: HandoutMode.checkout,
      );
      final ids = list.items.map((i) => i.assetId);
      expect(ids, contains('asset_demo_spare'));
      expect(ids, isNot(contains('asset_demo_40000013')));
    });

    test('a case check swaps a unit of the same product in for a missing one', () async {
      final api = withSpareXlr();
      final answer = await api.caseCheck.scanCaseCheck(
        kind: CaseKind.bundle,
        id: DemoData.cableKit.id,
        body: const CaseCheckScanRequest(
          code: '40000099',
          foundAssetIds: ['asset_demo_40000013'],
        ),
      );
      expect(answer.outcome, CaseCheckScanResultOutcome.swapped);
      expect(answer.assetId, 'asset_demo_spare');
      // 13 was ticked, so the spare took 14's place.
      expect(answer.swap?.partnerLabel, '40000014');
      final tags = answer.check!.items.map((i) => i.assetTag);
      expect(tags, containsAll(['40000013', '40000099']));
      expect(tags, isNot(contains('40000014')));
    });

    test('a unit not fit to go in a case is only foreign', () async {
      final api = withSpareXlr(status: AssetStatus.broken);
      final answer = await api.caseCheck.scanCaseCheck(
        kind: CaseKind.bundle,
        id: DemoData.cableKit.id,
        body: const CaseCheckScanRequest(code: '40000099', foundAssetIds: []),
      );
      expect(answer.outcome, CaseCheckScanResultOutcome.foreign);
      expect(answer.name, isNotNull);
      expect(answer.swap, isNull);
    });

    test('taking back never swaps', () async {
      final api = withSpareXlr();
      final scan = await api.productionHandout.scanIntoProductionHandout(
        productionId: 'prdn_demo_festival',
        mode: HandoutMode.checkin,
        body: const HandoutScanRequest(code: '40000099'),
      );
      expect(scan.swap, isNull);
      final spare = await api.inventory.getAssetByTag(tag: '40000099');
      expect(spare.bundleId, isNull);
    });
  });

  group('pack cases', () {
    const festival = 'prdn_demo_festival';
    const case16 = 'asset_demo_40000016';
    const case17 = 'asset_demo_40000017';

    Future<ScanResult> scan(
      String code, {
      String? into,
      HandoutMode mode = HandoutMode.checkout,
    }) => api.productionHandout.scanIntoProductionHandout(
      productionId: festival,
      mode: mode,
      body: HandoutScanRequest(code: code, packInto: into),
    );

    Future<ProductionHandout> list([HandoutMode mode = HandoutMode.checkout]) =>
        api.productionHandout.getProductionHandout(productionId: festival, mode: mode);

    test(
      'a case scanned is booked out and said to be one; what follows goes in',
      () async {
        final opened = await scan('40000016');
        expect(opened.packCase?.assetId, case16);
        expect(opened.packedInto, isNull);

        final packed = await scan('40000001', into: case16);
        expect(packed.packedInto, case16);
        expect(packed.packCase, isNull);

        final handout = await list();
        final box = handout.items.firstWhere((i) => i.assetId == case16);
        expect(box.isPackCase, isTrue);
        expect(box.done, isTrue);
        expect(box.packCase?.assetId, case16);
        final head = handout.items.firstWhere((i) => i.assetId == 'asset_demo_40000001');
        expect(head.packCase?.assetId, case16);
        expect(head.done, isTrue);
      },
    );

    test(
      'a case goes into a case, never in a circle, and part of a line splits',
      () async {
        await scan('40000016');
        await scan('40000017');
        await api.productionHandout.packIntoProductionCase(
          productionId: festival,
          body: const PackRequest(caseAssetId: case16, assetIds: [case17]),
        );
        var handout = await list();
        final inner = handout.items.firstWhere((i) => i.assetId == case17);
        expect(inner.packCase?.path.map((r) => r.assetId), [case16]);

        await expectLater(
          api.productionHandout.packIntoProductionCase(
            productionId: festival,
            body: const PackRequest(caseAssetId: case17, assetIds: [case16]),
          ),
          throwsA(
            isA<Object>().having(
              (e) => (unwrapError(e) as ApiException).code,
              'code',
              'pack_circle',
            ),
          ),
        );

        final cables = handout.lines.single;
        expect(cables.total, 10);
        await api.productionHandout.packIntoProductionCase(
          productionId: festival,
          body: PackRequest(
            caseAssetId: case17,
            line: ProductionListLineCount(key: cables.key, count: 3),
          ),
        );
        handout = await list();
        final inCase = handout.lines.firstWhere((l) => l.packCase != null);
        final loose = handout.lines.firstWhere((l) => l.packCase == null);
        expect(inCase.packCase?.assetId, case17);
        expect(inCase.packCase?.path.map((r) => r.assetId), [case16]);
        expect(inCase.total, 3);
        expect(inCase.done, 3);
        expect(loose.total, 7);
      },
    );

    test('the label names the production, the case and what is in it', () async {
      await scan('40000016');
      await scan('40000004', into: case16);
      final label = await api.productionHandout.getPackCaseLabel(
        productionId: festival,
        caseAssetId: case16,
      );
      expect(label.zpl, contains('Kiste 40000016'));
      expect(label.zpl, contains('ColorSource PAR'));
    });

    test('taking a unit back takes it out of its case', () async {
      await scan('40000016');
      await scan('40000004', into: case16);
      final back = await scan('40000016', mode: HandoutMode.checkin);
      expect(back.packCase?.assetId, case16);
      var handout = await list(HandoutMode.checkin);
      expect(
        handout.items
            .firstWhere((i) => i.assetId == 'asset_demo_40000004')
            .packCase
            ?.assetId,
        case16,
      );
      await scan('40000004', mode: HandoutMode.checkin);
      handout = await list(HandoutMode.checkin);
      expect(
        handout.items.firstWhere((i) => i.assetId == 'asset_demo_40000004').packCase,
        isNull,
      );
    });
  });
}
