// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'equipment_value_row.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

EquipmentValueRow _$EquipmentValueRowFromJson(Map<String, dynamic> json) =>
    EquipmentValueRow(
      productId: json['productId'] as String,
      name: json['name'] as String,
      manufacturer: json['manufacturer'] as String?,
      category: json['category'] as String,
      units: (json['units'] as num).toInt(),
      damaged: (json['damaged'] as num).toInt(),
      price: json['price'] as num?,
      value: json['value'] as num?,
      insured: json['insured'] as bool,
      insuredUnits: (json['insuredUnits'] as num).toInt(),
      insuredValue: json['insuredValue'] as num?,
    );

Map<String, dynamic> _$EquipmentValueRowToJson(EquipmentValueRow instance) =>
    <String, dynamic>{
      'productId': instance.productId,
      'name': instance.name,
      'manufacturer': ?instance.manufacturer,
      'category': instance.category,
      'units': instance.units,
      'damaged': instance.damaged,
      'price': ?instance.price,
      'value': ?instance.value,
      'insured': instance.insured,
      'insuredUnits': instance.insuredUnits,
      'insuredValue': ?instance.insuredValue,
    };
