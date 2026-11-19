// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

import 'asset_status.dart';
import 'asset_transaction.dart';
import 'inspection.dart';
import 'inspection_schedule.dart';
import 'list_kit.dart';
import 'location.dart';
import 'organization.dart';
import 'product.dart';
import 'product_document.dart';
import 'production.dart';

part 'asset_detail.g.dart';

@JsonSerializable()
class AssetDetail {
  const AssetDetail({
    required this.id,
    required this.status,
    required this.product,
    required this.location,
    required this.organization,
    required this.currentProduction,
    required this.history,
    this.assetTag,
    this.serialNumber,
    this.orgIndex,
    this.bundleId,
    this.checkedOutTo,
    this.parentAssetId,
    this.kit,
    this.isBundleCase,
    this.documents,
    this.inspectionIntervalMonths,
    this.nextInspectionDue,
    this.inspectionSchedules,
    this.inspections,
  });
  
  factory AssetDetail.fromJson(Map<String, Object?> json) => _$AssetDetailFromJson(json);
  
  final String id;

  /// The printed tag. Null for assets that have never been labelled.
  final String? assetTag;
  final String? serialNumber;

  /// The unit's number within its organization, 1 onwards, for its whole.
  /// life and never reused — shown as "#123". Not required, so an older.
  /// client keeps compiling.
  ///
  final int? orgIndex;

  /// `SOLD` and `DECOMMISSIONED` are end of life: the unit has left the.
  /// pool, cannot be booked or scanned onto anything, and is omitted from.
  /// listAssets. getAssetByTag still returns it, so a scan of a retired.
  /// sticker explains itself instead of reading as an unknown tag. Such a.
  /// unit is no longer *at* its `location` — that is where it stood when.
  /// it went.
  ///
  /// `UNAVAILABLE` is held back rather than gone: still in the pool, still.
  /// listed, still scannable onto a location, but a scan that would check.
  /// it out to a production is refused with `asset_unavailable`.
  /// `MAINTENANCE` and `BROKEN` describe condition only and do not stop a.
  /// checkout.
  ///
  final AssetStatus status;
  final Product product;
  final Location location;
  final Organization organization;
  final String? bundleId;

  /// The production the unit is out on right now, if any; its `location`.
  /// stays the shelf it goes back to. A production the caller may not.
  /// open is named by its organization instead. Sent by listAssets; not.
  /// required, so an older client keeps compiling.
  ///
  final String? checkedOutTo;

  /// Set when this unit is an accessory of another — its case, its power.
  /// supply, its brackets. An accessory travels with its parent: it is.
  /// booked, moved and returned whenever the parent is, and is never.
  /// picked on its own. Scanning it alone still moves only itself.
  ///
  final String? parentAssetId;

  /// The production this asset is currently checked out to, if any. A production of an organization the caller is not a member of is still reported — the unit is not free — but its `name` is that organization's name, since the caller may not see the production itself.
  final Production? currentProduction;

  /// The kit the unit is in, if any. Not required, so an older client.
  /// keeps compiling.
  ///
  final ListKit? kit;

  /// The unit is its kit's case (a container in it, see.
  /// `BundleDetail.caseUnitId`): its tag is the kit's number, and.
  /// scanning it means the whole kit. Show "Case of <kit>". Not.
  /// required, so an older client keeps compiling.
  ///
  final bool? isBundleCase;

  /// Most recent transactions first.
  final List<AssetTransaction> history;

  /// The product's PDFs, manuals first. Not required, so an older.
  /// client keeps compiling.
  ///
  final List<ProductDocument>? documents;

  /// Months between electrical (DGUV V3) inspections. Null when the.
  /// unit is not tracked for them. Not required, so an older client.
  /// keeps compiling.
  ///
  final int? inspectionIntervalMonths;

  /// When the next inspection of any type is due — derived, see the.
  /// `inspection` tag. Null when not tracked. Not required, so an.
  /// older client keeps compiling.
  ///
  final DateTime? nextInspectionDue;

  /// Every inspection type the unit is tracked for, in type order.
  /// Not required, so an older client keeps compiling.
  ///
  final List<InspectionSchedule>? inspectionSchedules;

  /// The unit's inspections of every type, latest first, at most.
  /// ten. Not required, so an older client keeps compiling.
  ///
  final List<Inspection>? inspections;

  Map<String, Object?> toJson() => _$AssetDetailToJson(this);
}
