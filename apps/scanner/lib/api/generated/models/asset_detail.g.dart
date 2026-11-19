// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'asset_detail.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AssetDetail _$AssetDetailFromJson(Map<String, dynamic> json) => AssetDetail(
  id: json['id'] as String,
  status: AssetStatus.fromJson(json['status'] as String),
  product: Product.fromJson(json['product'] as Map<String, dynamic>),
  location: Location.fromJson(json['location'] as Map<String, dynamic>),
  organization: Organization.fromJson(
    json['organization'] as Map<String, dynamic>,
  ),
  currentProduction: json['currentProduction'] == null
      ? null
      : Production.fromJson(json['currentProduction'] as Map<String, dynamic>),
  history: (json['history'] as List<dynamic>)
      .map((e) => AssetTransaction.fromJson(e as Map<String, dynamic>))
      .toList(),
  assetTag: json['assetTag'] as String?,
  serialNumber: json['serialNumber'] as String?,
  orgIndex: (json['orgIndex'] as num?)?.toInt(),
  bundleId: json['bundleId'] as String?,
  checkedOutTo: json['checkedOutTo'] as String?,
  parentAssetId: json['parentAssetId'] as String?,
  kit: json['kit'] == null
      ? null
      : ListKit.fromJson(json['kit'] as Map<String, dynamic>),
  isBundleCase: json['isBundleCase'] as bool?,
  documents: (json['documents'] as List<dynamic>?)
      ?.map((e) => ProductDocument.fromJson(e as Map<String, dynamic>))
      .toList(),
  inspectionIntervalMonths: (json['inspectionIntervalMonths'] as num?)?.toInt(),
  nextInspectionDue: json['nextInspectionDue'] == null
      ? null
      : DateTime.parse(json['nextInspectionDue'] as String),
  inspectionSchedules: (json['inspectionSchedules'] as List<dynamic>?)
      ?.map((e) => InspectionSchedule.fromJson(e as Map<String, dynamic>))
      .toList(),
  inspections: (json['inspections'] as List<dynamic>?)
      ?.map((e) => Inspection.fromJson(e as Map<String, dynamic>))
      .toList(),
);

Map<String, dynamic> _$AssetDetailToJson(AssetDetail instance) =>
    <String, dynamic>{
      'id': instance.id,
      'assetTag': ?instance.assetTag,
      'serialNumber': ?instance.serialNumber,
      'orgIndex': ?instance.orgIndex,
      'status': instance.status,
      'product': instance.product,
      'location': instance.location,
      'organization': instance.organization,
      'bundleId': ?instance.bundleId,
      'checkedOutTo': ?instance.checkedOutTo,
      'parentAssetId': ?instance.parentAssetId,
      'currentProduction': ?instance.currentProduction,
      'kit': ?instance.kit,
      'isBundleCase': ?instance.isBundleCase,
      'history': instance.history,
      'documents': ?instance.documents,
      'inspectionIntervalMonths': ?instance.inspectionIntervalMonths,
      'nextInspectionDue': ?instance.nextInspectionDue?.toIso8601String(),
      'inspectionSchedules': ?instance.inspectionSchedules,
      'inspections': ?instance.inspections,
    };
