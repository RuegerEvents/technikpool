// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

import 'equipment_value_row.dart';

part 'equipment_value.g.dart';

@JsonSerializable()
class EquipmentValue {
  const EquipmentValue({
    required this.rows,
  });
  
  factory EquipmentValue.fromJson(Map<String, Object?> json) => _$EquipmentValueFromJson(json);
  
  final List<EquipmentValueRow> rows;

  Map<String, Object?> toJson() => _$EquipmentValueToJson(this);
}
