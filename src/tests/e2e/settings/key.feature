Feature: The OpenAI key

  @REQ-028
  Scenario Outline: A key is stored only once OpenAI accepts it
    Given <earlier>
    When I save the key "<key>" <where>
    Then <result>

    Examples:
      | earlier                     | key                      | where                  | result                                                                      |
      | I have no OpenAI key saved  | sk-new-key               | on Settings            | the key is saved in a cookie the page's scripts can't read                  |
      | I have no OpenAI key saved  | an invalid key           | on Settings            | I see "OpenAI didn't accept this key. Check it and try again." and no key is saved |
      | I saved my OpenAI key       | an invalid key           | on Settings            | I see "OpenAI didn't accept this key. Check it and try again." and my earlier key is still saved |
      | I have no OpenAI key saved  | sk-mock-error:rate-limit | on Settings            | I see "AI provider rate limit reached, try again shortly" and no key is saved |
      | I have no OpenAI key saved  | sk-new-key               | in the welcome section | the key is saved in a cookie the page's scripts can't read                  |
      | I have no OpenAI key saved  | an invalid key           | in the welcome section | I see "OpenAI didn't accept this key. Check it and try again." and no key is saved |

  @REQ-029
  Scenario Outline: The key never reaches the browser
    Given <earlier>
    When <action>
    And I reload the page
    Then "sk-secret-value" is neither in the page nor in its readable cookies

    Examples:
      | earlier                                                    | action                                                  |
      | I have no OpenAI key saved                                 | I save the key "sk-secret-value" on Settings            |
      | I have no OpenAI key saved                                 | I save the key "sk-secret-value" in the welcome section |
      | my browser has the key "sk-secret-value" from an earlier visit | I go to my library                                  |
      | my browser has the key "sk-secret-value" from an earlier visit | I go to Settings                                    |

  @REQ-034
  Scenario: Settings is reachable from the start page
    When I open my library
    And I follow "Settings" in my library's side panel
    Then a dialog titled "Settings" opens over my library
    When I close it
    Then I see my library, with focus on "Settings"

  @REQ-234-4
  Scenario Outline: Settings shows whether a key is saved
    Given <earlier>
    When <action>
    Then the key card's badge reads "<badge>", <helper>

    Examples:
      | earlier                                                    | action                                  | badge      | helper                                                                    |
      | I have no OpenAI key saved                                 | I go to Settings                        | No key yet | with no word of a saved key                                               |
      | my browser has the key "sk-secret-value" from an earlier visit | I go to Settings                    | Key saved  | and "A key is saved. Enter a new one to replace it." sits above an empty key field |
      | I have no OpenAI key saved                                 | I save the key "sk-new-key" on Settings, choosing models later | Key saved  | and it says "A key is saved. Enter a new one to replace it." |

  @REQ-031
  Scenario Outline: Settings works before a key is stored
    Given <earlier>
    When I go to Settings
    Then <result>

    Examples:
      | earlier                                            | result                                                                   |
      | I have no OpenAI key saved                         | I can enter a key and instructions there                                 |
      | my browser has a key that OpenAI no longer accepts | I can enter a key and instructions there, and the model lists are empty |

  @REQ-234-5
  Scenario Outline: Settings uses plain labels
    Given <earlier>
    When <action>
    Then <check>

    Examples:
      | earlier                                            | action                                                         | check                                                                                                  |
      | I have no OpenAI key saved                         | I open Settings in English                                     | Settings shows its plain labels in English, with "Add your API key above to choose models."            |
      | I saved my OpenAI key                              | I open Settings in English                                     | Settings shows its plain labels in English, without "Add your API key above to choose models."         |
      | my browser has a key that OpenAI no longer accepts | I open Settings in English                                     | Settings shows its plain labels in English, without "Add your API key above to choose models."         |
      | I have no OpenAI key saved                         | I save the key "sk-new-key" on Settings, choosing models later | Settings says "Key saved. You can now create a comic." and no longer "Add your API key above to choose models." |
      | I have no OpenAI key saved                         | I open Settings in Swedish                                     | Settings shows its plain labels in Swedish, with "Add your API key above to choose models."            |
      | I saved my OpenAI key                              | I open Settings in Swedish                                     | Settings shows its plain labels in Swedish, without "Add your API key above to choose models."         |
