// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'equipment_value.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

EquipmentValue _$EquipmentValueFromJson(Map<String, dynamic> json) =>
    EquipmentValue(
      rows: (json['rows'] as List<dynamic>)
          .map((e) => EquipmentValueRow.fromJson(e as Map<String, dynamic>))
          .toList(),
    );

Map<String, dynamic> _$EquipmentValueToJson(EquipmentValue instance) =>
    <String, dynamic>{'rows': instance.rows};
