Feature: Filters in my library

  The side panel shows all comics, the quick strips or one series at a time, each with how
  many comics it holds (#788).

  @REQ-788-1
  Scenario: The side panel lists my comics by kind and series, with counts
    Given I made a comic from the article "https://example.com/article"
    And I made a new episode from it
    And I made a quick strip from the article "https://example.com/article"
    When I open my library
    Then the side panel offers "All comics" 3, "Quick strips" 1 and the first comic's title as a series with 2, with "All comics" chosen

  @REQ-788-2
  Scenario: Choosing quick strips shows only quick strips
    Given I made a comic from the article "https://example.com/article"
    And I made a quick strip from the article "https://example.com/article"
    When I choose "Quick strips" in my library's side panel
    Then I see only the quick strip, and "Quick strips" is marked as chosen
    When I choose "All comics" in my library's side panel
    Then I see both comics again

  @REQ-788-3
  Scenario: Choosing a series shows its episodes in order
    Given I made a comic from the article "https://example.com/article"
    And I made two new episodes from it
    When I choose the first comic's series in my library's side panel
    Then I see its 3 episodes as single tiles, the first one first

  @REQ-788-4
  Scenario: A filter with nothing left goes away
    Given I made a quick strip from the article "https://example.com/article"
    And I chose "Quick strips" in my library's side panel
    When I delete the quick strip from my library
    Then the side panel no longer offers "Quick strips", and "All comics" is chosen

  @REQ-788-5
  Scenario: The filters work on a phone and with a keyboard
    Given I made a comic from the article "https://example.com/article"
    And I made a quick strip from the article "https://example.com/article"
    When I open my library on a 320 px wide screen and choose "Quick strips" with the keyboard
    Then I see only the quick strip, a screen reader hears which filter is chosen, and nothing scrolls sideways
