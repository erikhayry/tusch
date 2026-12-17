Feature: The OpenAI key

  @REQ-028
  Scenario Outline: A key is stored only once OpenAI accepts it
    Given <earlier>
    When I save the key "<key>" <where>
    Then <result>

    Examples:
      | earlier                     | key                      | where                  | result                                                                      |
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
      | I have no OpenAI key saved                                 | I save the key "sk-secret-value" in the welcome section |

  @REQ-031
  Scenario Outline: Settings works before a key is stored
    Given <earlier>
    When I go to Settings
    Then <result>

    Examples:
      | earlier                                            | result                                                                   |
      | I have no OpenAI key saved                         | I can enter a key and instructions there                                 |
      | my browser has a key that OpenAI no longer accepts | I can enter a key and instructions there, and the model lists are empty |

  @REQ-234-3
  Scenario Outline: A key can be saved from the welcome section
    Given I have no OpenAI key saved
    When I save the key "<key>" in the welcome section and close any dialog that opens
    Then <result>

    Examples:
      | key            | result                                                                                                           |
      | sk-new-key     | the models dialog had opened, and the form gave way to "Key saved. You can now create a comic.", focused, and a "Create new comic" link |
      | an invalid key | no dialog had opened, and the welcome section says "OpenAI didn't accept this key. Check it and try again." under its key field |

  @REQ-234-5
  Scenario Outline: Settings uses plain labels
    Given <earlier>
    When <action>
    Then <check>

    Examples:
      | earlier                                            | action                                                         | check                                                                                                  |
      | I have no OpenAI key saved                         | I open Settings in Swedish                                     | Settings shows its plain labels in Swedish, with "Add your API key above to choose models."            |
      | I saved my OpenAI key                              | I open Settings in Swedish                                     | Settings shows its plain labels in Swedish, without "Add your API key above to choose models."         |
