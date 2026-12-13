// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'insured_unit.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InsuredUnit _$InsuredUnitFromJson(Map<String, dynamic> json) => InsuredUnit(
  assetId: json['assetId'] as String,
  orgIndex: (json['orgIndex'] as num).toInt(),
  assetTag: json['assetTag'] as String?,
  serialNumber: json['serialNumber'] as String?,
  purchaseDate: json['purchaseDate'] == null
      ? null
      : DateTime.parse(json['purchaseDate'] as String),
  status: json['status'] as String,
  productId: json['productId'] as String,
  name: json['name'] as String,
  manufacturer: json['manufacturer'] as String?,
  category: json['category'] as String,
  price: json['price'] as num?,
);

Map<String, dynamic> _$InsuredUnitToJson(InsuredUnit instance) =>
    <String, dynamic>{
      'assetId': instance.assetId,
      'orgIndex': instance.orgIndex,
      'assetTag': ?instance.assetTag,
      'serialNumber': ?instance.serialNumber,
      'purchaseDate': ?instance.purchaseDate?.toIso8601String(),
      'status': instance.status,
      'productId': instance.productId,
      'name': instance.name,
      'manufacturer': ?instance.manufacturer,
      'category': instance.category,
      'price': ?instance.price,
    };
