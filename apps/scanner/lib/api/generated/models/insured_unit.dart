// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

part 'insured_unit.g.dart';

@JsonSerializable()
class InsuredUnit {
  const InsuredUnit({
    required this.assetId,
    required this.orgIndex,
    required this.assetTag,
    required this.serialNumber,
    required this.purchaseDate,
    required this.status,
    required this.productId,
    required this.name,
    required this.manufacturer,
    required this.category,
    required this.price,
  });
  
  factory InsuredUnit.fromJson(Map<String, Object?> json) => _$InsuredUnitFromJson(json);
  
  final String assetId;
  final int orgIndex;
  final String? assetTag;
  final String? serialNumber;
  final DateTime? purchaseDate;
  final String status;
  final String productId;
  final String name;
  final String? manufacturer;
  final String category;
  final num? price;

  Map<String, Object?> toJson() => _$InsuredUnitToJson(this);
}
