Feature: AI models on Settings

  @REQ-469-2
  Scenario: The chosen models show once I save a key and choose models
    Given I'm on Settings before saving an OpenAI key
    When I save my OpenAI key there and save the models "gpt-6-luna" and "gpt-image-2.5-flare" in the dialog that opens
    Then the model pickers show "gpt-6-luna" and "gpt-image-2.5-flare", without a reload

  @REQ-480-2
  Scenario: Put off choosing models
    Given I'm on Settings before saving an OpenAI key
    When I save my OpenAI key there
    And I close the models dialog with "Later"
    Then the model pickers show no chosen model yet

  @REQ-480-3
  Scenario: No models dialog once models are saved
    Given I saved my OpenAI key and the models "gpt-6-luna" and "gpt-image-2.5-flare"
    When I save my OpenAI key again on Settings
    Then no models dialog opens

  @REQ-480-4
  Scenario: No models dialog for an invalid key
    Given I'm on Settings before saving an OpenAI key
    When I try to save an invalid OpenAI key there
    Then no models dialog opens

  @REQ-030
  Scenario: Users choose the text and image models
    Given I saved my OpenAI key
    When I save the models "gpt-6-luna" and "gpt-image-2.5-flare" on Settings
    Then the model pickers show "gpt-6-luna" and "gpt-image-2.5-flare", also after a reload

  @REQ-300-1
  Scenario Outline: Model pickers need a key
    Given <earlier>
    When <action>
    Then <state>

    Examples:
      | earlier                    | action                                                         | state                                                                          |
      | I have no OpenAI key saved | I open Settings in English                                     | the model pickers are replaced by "Add your API key above to choose models." |
      | I saved my OpenAI key      | I open Settings in English                                     | the model pickers show, and Tab reaches them                                  |
      | I have no OpenAI key saved | I save the key "sk-new-key" on Settings, choosing models later | the model pickers show, and Tab reaches them                                  |
