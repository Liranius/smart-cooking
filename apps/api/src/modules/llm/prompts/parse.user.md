请为以下输入生成菜谱：

菜名: {{dishName}}
{{#preferences}}用户偏好: {{preferences}}{{/preferences}}
份数: {{servings}}

可用资源（仅可从此列表选择 resourceId）:
{{#availableResources}}
- {{resourceId}}: {{name}} (type={{type}})
{{/availableResources}}

{{#availableIngredients}}
用户已有食材（参考）:
{{availableIngredients}}
{{/availableIngredients}}
