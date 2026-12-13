// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

part 'equipment_value_row.g.dart';

@JsonSerializable()
class EquipmentValueRow {
  const EquipmentValueRow({
    required this.productId,
    required this.name,
    required this.manufacturer,
    required this.category,
    required this.units,
    required this.damaged,
    required this.price,
    required this.value,
    required this.insured,
    required this.insuredUnits,
    required this.insuredValue,
  });
  
  factory EquipmentValueRow.fromJson(Map<String, Object?> json) => _$EquipmentValueRowFromJson(json);
  
  final String productId;
  final String name;
  final String? manufacturer;

  /// The category's German name, else its English one.
  final String category;

  /// Active units of the product in the organization.
  final int units;

  /// Of those, broken or in maintenance. Still counted.
  final int damaged;

  /// Net purchase price in EUR per unit; null when not set.
  final num? price;
  final num? value;

  /// Whether the organization insures the product.
  final bool insured;

  /// Units on the insurance list, after each unit's own setting.
  final int insuredUnits;
  final num? insuredValue;

  Map<String, Object?> toJson() => _$EquipmentValueRowToJson(this);
}
